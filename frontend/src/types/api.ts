export type Role = 'CUSTOMER' | 'MERCHANT' | 'RIDER' | 'ADMIN';

export type RouteView =
  | 'browse'
  | 'checkout'
  | 'orders'
  | 'catalog'
  | 'board'
  | 'reports'
  | 'tasks'
  | 'dispatch'
  | 'admin';

export type OrderListView = 'orders' | 'board' | 'dispatch';

export type OrderStatus =
  | 'WAITING'
  | 'ACCEPTED'
  | 'COOKING'
  | 'READY'
  | 'DELIVERING'
  | 'EXCEPTION'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderAction =
  | 'CANCEL'
  | 'REQUEST_CANCEL'
  | 'CONFIRM'
  | 'ACCEPT'
  | 'REJECT'
  | 'COOK'
  | 'APPROVE'
  | 'DECLINE'
  | 'READY'
  | 'ASSIGN'
  | 'RESTORE'
  | 'ABORT'
  | 'RETRY_REFUND'
  | 'PICK'
  | 'DELIVER'
  | 'EXCEPTION';

export type ShopStatus = 'OPEN' | 'PAUSED' | 'CLOSED';

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'FAILED' | 'REFUNDED';

export type CancelRequestStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'EXPIRED';

export type DeliveryTaskStatus = 'ASSIGNED' | 'PICKED' | 'DELIVERED' | 'EXCEPTION' | 'REVOKED';

export interface Actor {
  id: number;
  account: string;
  role: Role;
}

export interface Shop {
  id: number;
  owner_id: number;
  name: string;
  phone: string;
  areas: string;
  fee: number;
  status: ShopStatus;
  reason?: string | null;
  version: number;
}

export interface Dish {
  id: number;
  shop_id: number;
  name: string;
  category: string;
  price: number;
  stock: number;
  held: number;
  shelf: boolean;
  version: number;
  shop_name: string;
  shop_status: ShopStatus;
  fee: number;
  sellable: boolean;
}

export interface CartItem {
  id: number;
  shop_id: number;
  name: string;
  price: number;
  stock: number;
  shelf: boolean;
  fee: number;
  shop_name: string;
  areas: string;
  shop_status: ShopStatus;
  quantity: number;
}

export interface Address {
  id: number;
  customer_id: number;
  contact: string;
  phone: string;
  region: string;
  detail: string;
}

export interface SimilarOrder {
  id: number;
  order_no: string;
}

export interface OrderSummary {
  id: number;
  order_no: string;
  status: OrderStatus;
  total: number;
  shop_id: number;
  created_at: number;
  deadline: number;
  version: number;
  shop_name: string;
  refund_status: RefundStatus | null;
  pending_cancel: boolean;
}

export interface OrderItem {
  id: number;
  order_id: number;
  dish_id: number;
  name: string;
  price: number;
  quantity: number;
}

export interface CancelRequest {
  id: number;
  order_id: number;
  status: CancelRequestStatus;
  reason: string;
  reply: string | null;
  created_at: number;
  handled_by: number | null;
}

export interface DeliveryTask {
  id: number;
  status: DeliveryTaskStatus;
  reason: string | null;
  assigned_at: number;
  picked_at: number | null;
  ended_at: number | null;
  rider: string;
}

export interface OrderEvent {
  at_time: number;
  action: string;
  before_state: string;
  after_state: string;
  reason: string;
}

export interface OrderDetail extends OrderSummary {
  items_total: number;
  fee: number;
  contact: string;
  phone: string;
  address: string;
  reason: string | null;
  pay_no: string;
  refund_no: string | null;
  refund_reason: string | null;
  items: OrderItem[];
  requests: CancelRequest[];
  tasks: DeliveryTask[];
  events: OrderEvent[];
}

export interface RiderTask {
  id: number;
  order_id: number;
  status: DeliveryTaskStatus;
  reason: string | null;
  assigned_at: number;
  picked_at: number | null;
  ended_at: number | null;
  order_no: string;
  version: number;
  shop_name: string;
  shop_phone: string | null;
  contact: string | null;
  address: string | null;
  phone: string | null;
}

export interface AdminUser {
  id: number;
  account: string;
  role: Role;
  enabled: boolean;
}

export interface StatisticsGroup {
  status: OrderStatus;
  orders_count: number;
  receivable: number;
  paid: number;
  refunded: number;
  pending: number;
  failed: number;
  net: number;
}

export interface AuditLog {
  id: number;
  operator_id: number | null;
  role: string;
  at_time: number;
  target: string;
  order_id: number | null;
  shop_id: number | null;
  action: string;
  before_state: string;
  after_state: string;
  result: string;
  reason: string;
  request_no: string;
}

export interface CheckoutCommand {
  requestNo: string;
  addressId: number;
  items: {dishId: number; quantity: number; price: number}[];
  confirmedTotal: number;
  confirmedFee: number;
}

export interface CheckoutResult {
  id?: number;
  order_no?: string;
  status?: OrderStatus;
  total?: number;
  state?: 'PROCESSING' | 'RETRYABLE';
  requestNo?: string;
}

export interface RequotePayload {
  code: 'REQUOTE';
  message?: string;
  oldTotal: number;
  total: number;
  fee: number;
  items: {id: number; name: string; quantity: number; price: number}[];
}
