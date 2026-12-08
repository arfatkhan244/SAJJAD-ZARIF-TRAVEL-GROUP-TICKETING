export type UserRole = 'super_admin' | 'staff_admin' | 'agent';

export type GroupCategory =
  | 'Umrah'
  | 'Saudi Arabia'
  | 'UAE'
  | 'Qatar'
  | 'Bahrain'
  | 'Oman'
  | 'United Kingdom'
  | 'Other International Groups';

export const GROUP_CATEGORIES: GroupCategory[] = [
  'Umrah',
  'Saudi Arabia',
  'UAE',
  'Qatar',
  'Bahrain',
  'Oman',
  'United Kingdom',
  'Other International Groups',
];

export type BookingStatus = 'pending' | 'confirmed' | 'ticketed' | 'expired' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid';
export type AgencyStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type StaffPermissionKey =
  | 'manage_groups'
  | 'manage_flights'
  | 'manage_airlines'
  | 'manage_agents'
  | 'manage_bookings'
  | 'manage_tickets'
  | 'manage_payments'
  | 'view_reports'
  | 'manage_settings';

export type StaffPermissions = Record<StaffPermissionKey, boolean>;

export interface StaffAccount {
  id: string;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  staff_permissions: StaffPermissions;
  is_active: boolean | number;
  created_at: string;
}

export interface PortalUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  staffPermissions?: StaffPermissions;
  agencyId: string | null;
  agencyName: string | null;
  agencyStatus: AgencyStatus | null;
  creditLimit: number;
  phone: string;
  whatsapp: string;
  businessAddress: string;
  ownerName: string;
}

export interface Airline {
  id: string;
  name: string;
  iata_code: string;
  country: string;
  is_active: number;
}

export interface GroupAllocation {
  id: string;
  group_name: string;
  category: GroupCategory;
  airline_id: string;
  airline_name: string;
  airline_iata: string;
  origin_code: string;
  origin_city: string;
  destination_code: string;
  destination_city: string;
  departure_date: string;
  return_date: string | null;
  total_seats: number;
  available_seats: number;
  adult_fare: number;
  child_fare: number;
  infant_fare: number;
  baggage_allowance: string;
  booking_deadline: string;
  status: 'active' | 'closed' | 'sold_out';
  description: string | null;
  is_demo: number;
  flight_count?: number;
}

export interface Flight {
  id: string;
  group_id: string;
  airline_id: string;
  airline_name: string;
  airline_iata: string;
  flight_number: string;
  departure_airport: string;
  arrival_airport: string;
  departure_terminal: string;
  arrival_terminal: string;
  departure_date: string;
  departure_time: string;
  arrival_date: string;
  arrival_time: string;
  baggage_allowance: string;
  flight_status: 'scheduled' | 'limited' | 'closed' | 'cancelled';
  available_seats: number;
  adult_fare: number;
  child_fare: number;
  infant_fare: number;
  is_demo: number;
  group_name?: string;
  category?: GroupCategory;
  origin_code?: string;
  destination_code?: string;
}

export interface Booking {
  id: string;
  booking_reference: string;
  agent_id: string;
  agency_id: string;
  agency_name: string;
  agency_phone?: string;
  agency_email?: string;
  agency_address?: string;
  owner_name?: string;
  group_id: string;
  group_name: string;
  category: GroupCategory;
  flight_id: string;
  flight_number: string;
  airline_name: string;
  airline_iata: string;
  departure_airport: string;
  arrival_airport: string;
  departure_terminal: string;
  arrival_terminal: string;
  departure_date: string;
  departure_time: string;
  arrival_date: string;
  arrival_time: string;
  return_date?: string | null;
  baggage_allowance: string;
  adults_count: number;
  children_count: number;
  infants_count: number;
  seated_passengers: number;
  total_passengers: number;
  unit_adult_fare: number;
  unit_child_fare: number;
  unit_infant_fare: number;
  total_fare: number;
  amount_paid: number;
  remaining_balance: number;
  booking_status: BookingStatus;
  payment_status: PaymentStatus;
  airline_pnr: string | null;
  notes: string | null;
  is_demo: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
  uploaded_ticket_count?: number;
}

export interface BookingPassenger {
  id: string;
  booking_id: string;
  passenger_type: 'adult' | 'child' | 'infant';
  first_name: string;
  last_name: string;
  gender: 'Male' | 'Female';
  date_of_birth: string;
  nationality: string;
  passport_number: string;
  passport_expiry: string;
  ticket_number: string | null;
}

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by_name: string | null;
  reason: string | null;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  agency_id: string;
  agency_name?: string;
  booking_id: string;
  booking_reference?: string;
  payment_date: string;
  payment_method: string;
  amount: number;
  transaction_reference: string;
  notes: string | null;
  recorded_by_name?: string;
}

export interface LedgerEntry {
  id: string;
  agency_id: string;
  agency_name: string;
  booking_id: string | null;
  booking_reference: string | null;
  entry_type: 'debit' | 'credit' | 'adjustment';
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
}

export interface TicketDocument {
  id: string;
  booking_id: string;
  booking_reference?: string;
  agency_name?: string;
  flight_number?: string;
  departure_airport?: string;
  arrival_airport?: string;
  airline_pnr: string;
  ticket_number: string | null;
  file_name: string;
  storage_path?: string;
  download_url?: string;
  file_size: number;
  issued_at: string;
  uploaded_by_name?: string;
}

export interface PortalNotification {
  id: string;
  notification_type: string;
  booking_id: string | null;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface AgencyAccount {
  id: string;
  agency_name: string;
  owner_name: string;
  email: string;
  phone: string;
  whatsapp: string;
  business_address: string;
  status: AgencyStatus;
  credit_limit: number;
  username: string;
  booking_count: number;
  outstanding_balance: number;
  created_at: string;
}
