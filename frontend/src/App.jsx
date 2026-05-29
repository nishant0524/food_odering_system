import { useEffect, useMemo, useState } from 'react';
import './App.css';
import {
  apiLogin,
  apiMe,
  apiProducts,
  apiProductById,
  apiRegister,
  apiCreateOrder,
  apiOrders,
} from './api';

const PAGE = {
  PRODUCTS: 'products',
  PRODUCT: 'product',
  CART: 'cart',
  ORDERS: 'orders',
  LOGIN: 'login',
};

function getToken() {
  return localStorage.getItem('token') || '';
}

function setToken(t) {
  if (!t) localStorage.removeItem('token');
  else localStorage.setItem('token', t);
}

function App() {
  const [token, setTokenState] = useState(getToken());
  const [me, setMe] = useState(null);

  const [page, setPage] = useState(PAGE.PRODUCTS);
  const [productId, setProductId] = useState('');
  const [products, setProducts] = useState([]);
  const [productDetail, setProductDetail] = useState(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  const [cart, setCart] = useState([]); // { productId, name, price, qty }
  const cartTotal = useMemo(
    () => cart.reduce((sum, it) => sum + it.price * it.qty, 0),
    [cart],
  );

  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  async function refreshMe(tok) {
    const info = await apiMe(tok);
    setMe(info);
    return info;
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!token) {
          setMe(null);
          return;
        }
        const info = await refreshMe(token);
        if (alive) {
          if (page === PAGE.LOGIN) setPage(PAGE.PRODUCTS);
        }
      } catch {
        setToken('');
        setTokenState('');
        setMe(null);
        setPage(PAGE.LOGIN);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (page !== PAGE.PRODUCTS) return;
    let alive = true;
    (async () => {
      const list = await apiProducts({ search, category });
      if (alive) setProducts(list);
    })();
    return () => {
      alive = false;
    };
  }, [page, search, category]);

  useEffect(() => {
    if (page !== PAGE.PRODUCT) return;
    let alive = true;
    (async () => {
      const p = await apiProductById(productId);
      if (alive) setProductDetail(p);
    })();
    return () => {
      alive = false;
    };
  }, [page, productId]);

  function addToCart(p, qty = 1) {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === p._id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [...prev, { productId: p._id, name: p.name, price: p.price, qty }];
    });
    setToast('Added to cart');
  }

  function setQty(productId, qty) {
    const q = Number(qty);
    if (!Number.isFinite(q) || q < 1) return;
    setCart((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, qty: q } : it)),
    );
  }

  function removeItem(productId) {
    setCart((prev) => prev.filter((it) => it.productId !== productId));
  }

  async function placeOrder() {
    if (!token) {
      setPage(PAGE.LOGIN);
      return;
    }
    if (cart.length === 0) {
      setToast('Cart is empty');
      return;
    }

    const items = cart.map((it) => ({
      productId: it.productId,
      qty: it.qty,
    }));

    await apiCreateOrder(token, items);
    setCart([]);
    setToast('Order placed');
    setPage(PAGE.ORDERS);
  }

  async function logout() {
    setToken('');
    setTokenState('');
    setMe(null);
    setCart([]);
    setPage(PAGE.LOGIN);
  }

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).slice(0, 10);
  }, [products]);

  return (
    <div className="container">
      <div className="topbar">
        <div className="brand">Food Order</div>

        <div className="nav">
          <button className="btn" onClick={() => setPage(PAGE.PRODUCTS)}>
            Products
          </button>
          <button className="btn" onClick={() => setPage(PAGE.CART)}>
            Cart ({cart.length})
          </button>
          <button
            className="btn"
            onClick={() => {
              if (!token) return setPage(PAGE.LOGIN);
              setPage(PAGE.ORDERS);
            }}
          >
            Orders
          </button>
          {token ? (
            <button className="btn" onClick={logout}>
              Logout
            </button>
          ) : (
            <button className="btn primary" onClick={() => setPage(PAGE.LOGIN)}>
              Login
            </button>
          )}
        </div>
      </div>

      {toast ? <div className="small" style={{ marginBottom: 12 }}>{toast}</div> : null}

      {page === PAGE.PRODUCTS ? (
        <div>
          <div className="hero card">
            <div className="kv">
              <div>
                <div className="small">Search & filter</div>
                <div style={{ fontWeight: 800, fontSize: 18, marginTop: 4 }}>
                  Order your favorite food
                </div>
              </div>
              <div className="badge">{products.length} items</div>
            </div>

            <div className="hr" />

            <div className="split">
              <div className="left">
                <label className="label">Search</label>
                <input
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="e.g., pizza, burger"
                />
              </div>
              <div className="right">
                <label className="label">Category</label>
                <input
                  className="input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g., Pizza"
                  list="cats"
                />
                <datalist id="cats">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          <div className="grid products">
            {products.map((p) => (
              <div key={p._id} className="card product">
                <div className="productTitle">{p.name}</div>
                <div className="small">{p.category}</div>
                <div style={{ marginTop: 6, color: 'var(--muted)' }}>
                  {p.description}
                </div>
                <div style={{ marginTop: 10, fontWeight: 800 }}>
                  ₹ {p.price}
                </div>
                <div className="actionsRow">
                  <button
                    className="btn"
                    onClick={() => {
                      setProductId(p._id);
                      setPage(PAGE.PRODUCT);
                    }}
                  >
                    Details
                  </button>
                  <button className="btn primary" onClick={() => addToCart(p, 1)}>
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {page === PAGE.PRODUCT ? (
        <div className="card">
          {!productDetail ? (
            <div className="small">Loading...</div>
          ) : (
            <>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>
                    {productDetail.name}
                  </div>
                  <div className="small">{productDetail.category}</div>
                </div>
                <button className="btn" onClick={() => setPage(PAGE.PRODUCTS)}>
                  Back
                </button>
              </div>
              <div className="hr" />
              <div style={{ color: 'var(--muted)' }}>{productDetail.description}</div>
              <div style={{ marginTop: 12, fontWeight: 900 }}>₹ {productDetail.price}</div>

              <div className="actionsRow">
                <button className="btn" onClick={() => addToCart(productDetail, 1)}>
                  Add to cart
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    addToCart(productDetail, 1);
                    setPage(PAGE.CART);
                  }}
                >
                  Buy now
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {page === PAGE.CART ? (
        <div className="split">
          <div className="left">
            <div className="card">
              <div style={{ fontWeight: 900, marginBottom: 10 }}>Your Cart</div>
              {cart.length === 0 ? (
                <div className="small">Cart is empty. Add items from Products.</div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {cart.map((it) => (
                    <div key={it.productId} className="card" style={{ padding: 12 }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ fontWeight: 800 }}>{it.name}</div>
                          <div className="small">₹ {it.price} each</div>
                        </div>
                        <button className="btn danger" onClick={() => removeItem(it.productId)}>
                          Remove
                        </button>
                      </div>

                      <div className="hr" />
                      <div className="qtyRow">
                        <button
                          className="qtyBtn"
                          onClick={() => setQty(it.productId, it.qty - 1)}
                          disabled={it.qty <= 1}
                        >
                          -
                        </button>
                        <input
                          className="input"
                          style={{ width: 92, textAlign: 'center' }}
                          value={it.qty}
                          onChange={(e) => setQty(it.productId, e.target.value)}
                        />
                        <button className="qtyBtn" onClick={() => setQty(it.productId, it.qty + 1)}>
                          +
                        </button>
                      </div>
                      <div style={{ marginTop: 8, fontWeight: 900 }}>
                        Line total: ₹ {it.price * it.qty}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="right">
            <div className="card">
              <div style={{ fontWeight: 900, marginBottom: 10 }}>Summary</div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="small">Total</div>
                <div style={{ fontWeight: 900 }}>₹ {cartTotal.toFixed(2)}</div>
              </div>
              <div className="hr" />
              <button className="btn primary" style={{ width: '100%' }} onClick={placeOrder}>
                Place order
              </button>
              {!token ? (
                <div className="small" style={{ marginTop: 10 }}>
                  Login required to place orders.
                </div>
              ) : me ? (
                <div className="small" style={{ marginTop: 10 }}>
                  Ordering as {me.name}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {page === PAGE.ORDERS ? (
        <Orders token={token} />
      ) : null}

      {page === PAGE.LOGIN ? (
        <Auth
          onSuccess={(newToken) => {
            setTokenState(newToken);
            setToken(newToken);
            refreshMe(newToken).then(() => setPage(PAGE.PRODUCTS));
          }}
        />
      ) : null}
    </div>
  );
}

function Orders({ token }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setErr('');
        const list = await apiOrders(token);
        if (alive) setOrders(list);
      } catch (e) {
        if (alive) setErr(String(e.message || e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  if (loading) return <div className="card small">Loading orders...</div>;
  if (err) return <div className="card small">Error: {err}</div>;

  return (
    <div className="card">
      <div style={{ fontWeight: 900, marginBottom: 10 }}>Your Orders</div>
      {orders.length === 0 ? (
        <div className="small">No orders yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {orders.map((o) => (
            <div key={o._id} className="card" style={{ padding: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div style={{ fontWeight: 900 }}>₹ {o.total?.toFixed?.(2) ?? o.total}</div>
                <div className="badge">{o.status}</div>
              </div>
              <div className="small" style={{ marginTop: 6 }}>
                Items: {o.items?.reduce((s, it) => s + it.qty, 0)} • {new Date(o.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Auth({ onSuccess }) {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      if (mode === 'register') {
        if (!name.trim()) throw new Error('Name required');
        if (!email.includes('@')) throw new Error('Valid email required');
        if (String(password).length < 6) throw new Error('Password must be 6+ chars');

        await apiRegister({ name, email, password });
        setMode('login');
        setErr('Registered! Please login.');
        return;
      }

      if (!email.includes('@')) throw new Error('Valid email required');
      if (!password) throw new Error('Password required');

      const data = await apiLogin({ email, password });
      onSuccess(data.token);
    } catch (ex) {
      setErr(String(ex.message || ex));
    }
  }

  return (
    <div className="split">
      <div className="left">
        <div className="card">
          <div style={{ fontWeight: 900, marginBottom: 10 }}>
            {mode === 'login' ? 'Login' : 'Register'}
          </div>

          <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
            {mode === 'register' ? (
              <div>
                <label className="label">Name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            ) : null}

            <div>
              <label className="label">Email</label>
              <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {err ? <div className="small" style={{ color: 'var(--danger)' }}>{err}</div> : null}

            <button className="btn primary" type="submit">
              {mode === 'login' ? 'Login' : 'Create account'}
            </button>
          </form>

          <div className="hr" />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="btn" type="button" onClick={() => setMode('login')} disabled={mode === 'login'}>
              Login
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setMode('register')}
              disabled={mode === 'register'}
            >
              Register
            </button>
          </div>
        </div>
      </div>

      <div className="right">
        <div className="card">
          <div style={{ fontWeight: 900, marginBottom: 8 }}>Demo credentials</div>
          <div className="small">
            Register first (no admin panel needed). Then login using your email/password.
          </div>
          <div className="hr" />
          <div className="small">
            This app supports:
            <div>• Search products</div>
            <div>• Product details</div>
            <div>• Cart & place order</div>
            <div>• Login/Registration (JWT)</div>
            <div>• My orders</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
