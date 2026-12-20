import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  GELAI_PRODUCTS,
  GELAI_WHATSAPP_DISPLAY,
  GELAI_WHATSAPP_NUMBER,
  type GelaiOpsOrder,
  type GelaiProduct,
} from '../gelaiProposalData';

interface CartItem {
  key: string;
  product: GelaiProduct;
  size: '300ml' | '500ml';
  unitPrice: number;
  qty: number;
}

interface GelaiStoreDemoProps {
  onOrderCreated?: (order: GelaiOpsOrder) => void;
}

const formatBrl = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const GelaiStoreDemo: React.FC<GelaiStoreDemoProps> = ({ onOrderCreated }) => {
  const [category, setCategory] = useState<'all' | GelaiProduct['category']>('all');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, '300ml' | '500ml'>>({});
  const [cart, setCart] = useState<CartItem[]>([
    {
      key: 'acai-nutella-300ml',
      product: GELAI_PRODUCTS[1],
      size: '300ml',
      unitPrice: GELAI_PRODUCTS[1].prices['300ml'],
      qty: 1,
    },
  ]);
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [customerName, setCustomerName] = useState('');
  const [neighborhood, setNeighborhood] = useState('Jardim Amanda · Hortolândia');
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);
  const [completedOrderText, setCompletedOrderText] = useState<string | null>(null);

  const visibleProducts = useMemo(() => {
    if (category === 'all') return GELAI_PRODUCTS;
    return GELAI_PRODUCTS.filter((p) => p.category === category);
  }, [category]);

  const getSize = (p: GelaiProduct): '300ml' | '500ml' => {
    const saved = selectedSizes[p.id];
    if (saved && p.prices[saved] !== undefined) return saved;
    return '300ml';
  };

  const addToCart = (product: GelaiProduct) => {
    const size = getSize(product);
    const unitPrice = product.prices[size] ?? product.prices['300ml'];
    const key = `${product.id}-${size}`;
    setCompletedOrderText(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { key, product, size, unitPrice, qty: 1 }];
    });
  };

  const updateQty = (key: string, delta: number) => {
    setCompletedOrderText(null);
    setCart((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const subtotal = cart.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);
  const discount = couponApplied ? subtotal * 0.1 : 0;
  const deliveryFee = fulfillment === 'delivery' && cart.length > 0 ? 6.0 : 0;
  const total = Math.max(0, subtotal - discount + deliveryFee);

  const applyCoupon = () => {
    if (couponCode.trim().toUpperCase() === 'GELAI10') {
      setCouponApplied(true);
    } else {
      setCouponApplied(false);
    }
  };

  const handleSimulateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const cleanCustomer = customerName.trim() || 'Cliente Teste';
    const itemsList = cart
      .map((i) => `${i.qty}x ${i.product.name} (${i.size})`)
      .join(' + ');

    const summary = [
      `Pedido Simulado — Gelaí Açaí na Garrafa`,
      `Cliente: ${cleanCustomer}`,
      `Modalidade: ${fulfillment === 'delivery' ? `Entrega (${neighborhood})` : 'Retirada no local'}`,
      `Itens: ${itemsList}`,
      couponApplied ? `Cupom GELAI10: -${formatBrl(discount)}` : null,
      `Total: ${formatBrl(total)} (Pix / Cartão)`,
    ]
      .filter(Boolean)
      .join('\n');

    setCompletedOrderText(summary);

    if (onOrderCreated) {
      onOrderCreated({
        id: `#GL-${Math.floor(106 + Math.random() * 890)}`,
        customer: cleanCustomer,
        neighborhood: fulfillment === 'delivery' ? neighborhood : 'Retirada · Hortolândia',
        itemsSummary: itemsList,
        total,
        channel: 'Loja Digital',
        status: 'recebido',
        time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      });
    }
  };

  const whatsappHref = completedOrderText
    ? `https://wa.me/${GELAI_WHATSAPP_NUMBER}?text=${encodeURIComponent(completedOrderText)}`
    : `https://wa.me/${GELAI_WHATSAPP_NUMBER}`;

  return (
    <div className="ys-gelai-store">
      <div className="ys-gelai-store__catalog">
        <div className="ys-gelai-store__topbar">
          <div>
            <span className="ys-gelai-store__brand">Gelaí · Vitrine Digital</span>
            <p className="ys-gelai-store__note">
              Compra em 3 toques no celular, sem exigir cadastro ou senha.
            </p>
          </div>
          <div className="ys-gelai-store__filters" role="tablist" aria-label="Categorias">
            {(
              [
                ['all', 'Todos'],
                ['acai', 'Açaí'],
                ['batida', 'Batidas'],
                ['sazonal', 'Sazonal'],
                ['combo', 'Festas & Atacado'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={category === id}
                className={`ys-gelai-pill ${category === id ? 'is-active' : ''}`}
                onClick={() => setCategory(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ys-gelai-products">
          {visibleProducts.map((product) => {
            const activeSize = getSize(product);
            const activePrice = product.prices[activeSize] ?? product.prices['300ml'];
            const has500 = product.prices['500ml'] !== undefined;
            return (
              <article key={product.id} className="ys-gelai-product">
                <div
                  className="ys-gelai-product__swatch"
                  style={{ '--gelai-product-accent': product.accentColor } as React.CSSProperties}
                >
                  <div className="ys-gelai-product__head">
                    <span className="ys-gelai-product__cat">{product.categoryLabel}</span>
                    {product.badge && (
                      <span className="ys-gelai-product__badge">{product.badge}</span>
                    )}
                  </div>
                  <h4 className="ys-gelai-product__title">{product.name}</h4>
                  <p className="ys-gelai-product__desc">{product.description}</p>
                </div>

                <div className="ys-gelai-product__footer">
                  <div className="ys-gelai-product__sizes">
                    <button
                      type="button"
                      className={`ys-gelai-size-btn ${activeSize === '300ml' ? 'is-active' : ''}`}
                      onClick={() =>
                        setSelectedSizes((prev) => ({ ...prev, [product.id]: '300ml' }))
                      }
                    >
                      {product.category === 'combo' ? '10 un.' : '300ml'}
                    </button>
                    {has500 && (
                      <button
                        type="button"
                        className={`ys-gelai-size-btn ${activeSize === '500ml' ? 'is-active' : ''}`}
                        onClick={() =>
                          setSelectedSizes((prev) => ({ ...prev, [product.id]: '500ml' }))
                        }
                      >
                        500ml
                      </button>
                    )}
                  </div>

                  <div className="ys-gelai-product__buy">
                    <strong className="ys-gelai-product__price">{formatBrl(activePrice)}</strong>
                    <button
                      type="button"
                      className="ys-gelai-add-btn"
                      onClick={() => addToCart(product)}
                    >
                      <Plus size={14} aria-hidden="true" /> Adicionar
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <aside className="ys-gelai-cart" aria-label="Carrinho simulado">
        <div className="ys-gelai-cart__head">
          <span className="ys-gelai-cart__title">
            <ShoppingBag size={16} aria-hidden="true" /> Seu Pedido ({cart.reduce((a, b) => a + b.qty, 0)})
          </span>
          {cart.length > 0 && (
            <button
              type="button"
              className="ys-gelai-cart__clear"
              onClick={() => {
                setCart([]);
                setCompletedOrderText(null);
              }}
            >
              <Trash2 size={13} aria-hidden="true" /> Limpar
            </button>
          )}
        </div>

        {cart.length === 0 ? (
          <p className="ys-gelai-cart__empty">
            Adicione garrafas ao lado para testar o fluxo de checkout sem cadastro.
          </p>
        ) : (
          <ul className="ys-gelai-cart__items">
            {cart.map((item) => (
              <li key={item.key} className="ys-gelai-cart__item">
                <div>
                  <strong>{item.product.name}</strong>
                  <span>
                    {item.size} · {formatBrl(item.unitPrice)}
                  </span>
                </div>
                <div className="ys-gelai-qty">
                  <button
                    type="button"
                    aria-label="Diminuir"
                    onClick={() => updateQty(item.key, -1)}
                  >
                    <Minus size={12} />
                  </button>
                  <span>{item.qty}</span>
                  <button
                    type="button"
                    aria-label="Aumentar"
                    onClick={() => updateQty(item.key, 1)}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form className="ys-gelai-cart__form" onSubmit={handleSimulateOrder}>
          <div className="ys-gelai-fulfillment">
            <button
              type="button"
              className={fulfillment === 'delivery' ? 'is-active' : ''}
              onClick={() => setFulfillment('delivery')}
            >
              Entrega
            </button>
            <button
              type="button"
              className={fulfillment === 'pickup' ? 'is-active' : ''}
              onClick={() => setFulfillment('pickup')}
            >
              Retirada (R$ 0)
            </button>
          </div>

          <label className="ys-gelai-field">
            <span>Seu nome (sem criar conta)</span>
            <input
              type="text"
              placeholder="Ex: Rafael"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </label>

          {fulfillment === 'delivery' && (
            <label className="ys-gelai-field">
              <span>
                <MapPin size={12} aria-hidden="true" /> Bairro / Região
              </span>
              <select value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)}>
                <option value="Jardim Amanda · Hortolândia">Jardim Amanda · Hortolândia</option>
                <option value="Centro · Hortolândia">Centro · Hortolândia</option>
                <option value="Jd. Rosolém · Hortolândia">Jd. Rosolém · Hortolândia</option>
                <option value="Parque Gabriel · Hortolândia">Parque Gabriel · Hortolândia</option>
              </select>
            </label>
          )}

          <div className="ys-gelai-coupon">
            <input
              type="text"
              placeholder="Cupom (use GELAI10)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
            />
            <button type="button" onClick={applyCoupon}>
              <Tag size={13} aria-hidden="true" /> Aplicar
            </button>
          </div>
          {couponApplied && (
            <span className="ys-gelai-coupon__ok">Cupom GELAI10 aplicado (10% off)</span>
          )}

          <div className="ys-gelai-totals">
            <div>
              <span>Subtotal</span>
              <span>{formatBrl(subtotal)}</span>
            </div>
            {couponApplied && (
              <div>
                <span>Desconto (10%)</span>
                <span>-{formatBrl(discount)}</span>
              </div>
            )}
            <div>
              <span>Entrega</span>
              <span>{fulfillment === 'delivery' ? formatBrl(deliveryFee) : 'Grátis'}</span>
            </div>
            <div className="ys-gelai-totals__final">
              <strong>Total</strong>
              <strong>{formatBrl(total)}</strong>
            </div>
          </div>

          <button
            type="submit"
            className="ys-gelai-checkout-btn"
            disabled={cart.length === 0}
          >
            Simular Finalização (Pix / Pedido)
          </button>
        </form>

        {completedOrderText && (
          <div className="ys-gelai-order-result">
            <div className="ys-gelai-order-result__head">
              <CheckCircle2 size={16} aria-hidden="true" />
              <strong>Pedido enviado ao Painel de Gestão!</strong>
            </div>
            <pre>{completedOrderText}</pre>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="ys-gelai-wa-link"
            >
              <span>Abrir no WhatsApp {GELAI_WHATSAPP_DISPLAY}</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        )}
      </aside>
    </div>
  );
};
