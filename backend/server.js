const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(express.json());

mongoose
  .connect('mongodb://localhost:27017/foodOrderingDB')
  .then(() => console.log('Mongo connected'))
  .catch((err) => console.log('Mongo error:', err));

// ===== Models =====
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true }
});

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  category: { type: String, default: 'General', trim: true },
  imageUrl: { type: String, default: '' },
  isAvailable: { type: Boolean, default: true }
});

const orderItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, required: true },
  qty: { type: Number, required: true, min: 1 },
  priceAtOrder: { type: Number, required: true, min: 0 }
});

const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  items: { type: [orderItemSchema], required: true },
  total: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['Placed', 'Preparing', 'Delivered'], default: 'Placed' },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Product = mongoose.model('Product', productSchema);
const Order = mongoose.model('Order', orderSchema);

// ===== Auth helpers =====
const JWT_SECRET = 'exam-secret-change-me';

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload; // { id, email }
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function basicEmailOk(email) {
  return typeof email === 'string' && email.includes('@') && email.includes('.');
}

// ===== Routes =====
// Auth
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !basicEmailOk(email) || !password) return res.status(400).json({ error: 'Missing fields' });
    if (String(password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 chars' });

    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) return res.status(400).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), passwordHash });

    return res.status(201).json({ id: user._id, name: user.name, email: user.email });
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!basicEmailOk(email) || !password) return res.status(400).json({ error: 'Missing fields' });

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(400).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: '2h' });
    return res.json({ token });
  } catch {
    return res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/me', authRequired, async (req, res) => {
  const user = await User.findById(req.user.id).select('_id name email');
  return res.json({ id: user._id, name: user.name, email: user.email });
});

// Products
app.get('/api/products', async (req, res) => {
  const q = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();

  const filter = { isAvailable: true };
  if (q) filter.name = { $regex: q, $options: 'i' };
  if (category) filter.category = category;

  const products = await Product.find(filter).sort({ name: 1 }).limit(50);
  return res.json(products);
});

app.get('/api/products/:id', async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product || !product.isAvailable) return res.status(404).json({ error: 'Product not found' });
  return res.json(product);
});

// Order create + list
app.post('/api/orders', authRequired, async (req, res) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Cart is empty' });

    // Validate quantities + fetch products
    const normalized = [];
    for (const it of items) {
      const qty = Number(it.qty);
      if (!it.productId || !Number.isFinite(qty) || qty < 1) return res.status(400).json({ error: 'Invalid cart item' });
      normalized.push({ productId: it.productId, qty });
    }

    const productDocs = await Product.find({ _id: { $in: normalized.map((x) => x.productId) } });
    const map = new Map(productDocs.map((p) => [String(p._id), p]));

    let total = 0;
    const orderItems = [];
    for (const it of normalized) {
      const p = map.get(String(it.productId));
      if (!p || !p.isAvailable) return res.status(400).json({ error: 'Invalid product in cart' });
      const priceAtOrder = p.price;
      total += priceAtOrder * it.qty;
      orderItems.push({ productId: p._id, qty: it.qty, priceAtOrder });
    }

    const order = await Order.create({
      userId: req.user.id,
      items: orderItems,
      total,
      status: 'Placed'
    });

    return res.status(201).json(order);
  } catch {
    return res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/orders', authRequired, async (req, res) => {
  const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
  return res.json(orders);
});

// ===== Seed (simple) =====
async function seedIfEmpty() {
  const count = await Product.countDocuments();
  if (count > 0) return;

  await Product.insertMany([
    { name: 'Margherita Pizza', description: 'Cheesy classic', price: 8.5, category: 'Pizza', imageUrl: '' },
    { name: 'Veg Burger', description: 'Crispy veggie patty', price: 6.0, category: 'Burgers', imageUrl: '' },
    { name: 'Cheese Pasta', description: 'Creamy cheese pasta', price: 7.5, category: 'Pasta', imageUrl: '' },
    { name: 'Chicken Wings', description: 'Spicy wings', price: 9.0, category: 'Starters', imageUrl: '' },
    { name: 'Fresh Salad', description: 'Healthy veggies', price: 5.5, category: 'Salads', imageUrl: '' }
  ]);
  console.log('Seeded products');
}

seedIfEmpty();

app.listen(5001, () => console.log('API running on 5001'));
