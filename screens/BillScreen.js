import React, { useMemo } from 'react';
import DocPreview from '../components/DocPreview';
import { useLoad } from '../components/useData';
import { useAuth } from '../components/AuthContext';
import { api } from '../services/api';
import { buildBill } from '../services/documents';
import { PrintBillButton } from '../components/PrintBill';

/*
  Bill for one order: preview, then share as PDF or image.
  Staff: any order of their branch. Customer: their own order. Guest: params.key (order access key).
  params.order (held: true): an invoice for an order not placed yet (it is in Held orders), built on this device.
*/
export default function BillScreen({ route }) {
  const { shop, isSeller } = useAuth();
  const { id, key, order: given, held } = route.params || {};
  const { data: fetched, loading, error, reload } = useLoad(
    () => (given ? Promise.resolve(given) : (isSeller ? api.adminOrder(id) : key ? api.trackOrder(id, key) : api.myOrder(id)).then((r) => r.order)),
    [id, key, isSeller, given],
  );
  const order = given || fetched;
  const model = useMemo(() => {
    if (!order) return null;
    return buildBill(order, shop); // order.invoice: titled INVOICE, no status / payment
  }, [order, shop]);

  return (
    <DocPreview
      title={held ? 'Invoice' : 'Bill'}
      subtitle={order ? `${order.order_no} · ${order.name}${held ? ' · order on hold' : ''}` : ''}
      model={model}
      fileName={order ? `${held ? 'Invoice' : 'Bill'}-${order.order_no}-${order.name}` : 'Bill'}
      loading={!given && loading}
      error={given ? null : error}
      onRetry={reload}
      extraFooter={isSeller && order ? <PrintBillButton order={order} title={held ? 'Print invoice' : 'Print bill'} style={{ marginBottom: 10 }} /> : null}
    />
  );
}
