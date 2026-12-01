# Orders — States

## Order.status
- **Transitions**:
  - `created -> approved`
  - `approved -> shipped`
  - `approved -> approved` (durum değişmez)
- **Illegal Transitions**: `shipped -> cancelled`, `cancelled -> approved`

## Çelişkiler
- `created -> shipped` burada yazıyor ama madde değil.
