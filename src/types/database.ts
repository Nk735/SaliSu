export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Insert<Row, Required extends keyof Row> =
  Pick<Row, Required> & Partial<Omit<Row, Required>>;

type Relation<
  ForeignKey extends string,
  Column extends string,
  ReferencedRelation extends string,
  ReferencedColumn extends string,
  OneToOne extends boolean = false,
> = {
  foreignKeyName: ForeignKey;
  columns: [Column];
  isOneToOne: OneToOne;
  referencedRelation: ReferencedRelation;
  referencedColumns: [ReferencedColumn];
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  preferred_destination: Database["public"]["Enums"]["destination_name"] | null;
  starting_zone: string | null;
  maps_label: string | null;
  maps_url: string | null;
  fuel_type: Database["public"]["Enums"]["fuel_type_name"] | null;
  consumption_km_l: number | null;
  onboarding_completed: boolean;
  theme: string;
  created_at: string;
  updated_at: string;
  car_info: string | null;
  registration_number: number;
  show_only_starting_zone: boolean;
  additional_starting_zone: string | null;
  additional_starting_zones: string[];
};

type TripRow = {
  id: string;
  driver_id: string;
  type: Database["public"]["Enums"]["trip_type"];
  origin_zone: string;
  destination: Database["public"]["Enums"]["destination_name"];
  departure_at: string;
  direction: string;
  return_departure_at: string | null;
  is_recurring: boolean;
  recurrence_days: number[] | null;
  recurrence_until: string | null;
  recurrence_group_id: string | null;
  seats_available: number;
  price_per_passenger: number;
  fuel_type: Database["public"]["Enums"]["fuel_type_name"] | null;
  distance_km: number | null;
  note: string | null;
  maps_label: string | null;
  maps_url: string | null;
  status: Database["public"]["Enums"]["trip_status"];
  created_at: string;
};

type TripRequestRow = {
  id: string;
  trip_id: string;
  passenger_id: string;
  status: Database["public"]["Enums"]["request_status"];
  seats: number;
  created_at: string;
};

type ConversationRow = {
  id: string;
  trip_id: string | null;
  recurrence_group_id: string | null;
  participant_ids: string[];
  created_at: string;
  archived_at: string | null;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  maps_url: string | null;
  maps_label: string | null;
  created_at: string;
};

type FavoriteRow = {
  user_id: string;
  favorite_user_id: string;
  created_at: string;
};

type ReviewRow = {
  id: string;
  trip_request_id: string | null;
  car_invite_id: string | null;
  reviewer_id: string;
  driver_id: string;
  rating: number;
  tags: string[];
  comment: string | null;
  created_at: string;
};

type FuelPriceRow = {
  fuel_type: Database["public"]["Enums"]["fuel_type_name"];
  price: number;
  region: string;
  updated_at: string;
};

type CarInviteRow = {
  id: string;
  trip_id: string;
  inviter_id: string;
  requester_id: string;
  status: Database["public"]["Enums"]["car_invite_status"];
  created_at: string;
  updated_at: string;
};

type UserBadgeRow = {
  user_id: string;
  badge_code:
    | "first_100"
    | "super_reviewed"
    | "km_100"
    | "km_500"
    | "km_1000"
    | "safe_5"
    | "safe_20"
    | "safe_50";
  awarded_at: string;
};

type ConversationReadRow = {
  conversation_id: string;
  user_id: string;
  last_read_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Insert<ProfileRow, "id">;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      trips: {
        Row: TripRow;
        Insert: Insert<TripRow, "driver_id" | "type" | "origin_zone" | "destination" | "departure_at">;
        Update: Partial<TripRow>;
        Relationships: [
          Relation<"trips_driver_id_fkey", "driver_id", "profiles", "id">,
        ];
      };
      trip_requests: {
        Row: TripRequestRow;
        Insert: Insert<TripRequestRow, "trip_id" | "passenger_id">;
        Update: Partial<TripRequestRow>;
        Relationships: [
          Relation<"trip_requests_trip_id_fkey", "trip_id", "trips", "id">,
          Relation<"trip_requests_passenger_id_fkey", "passenger_id", "profiles", "id">,
        ];
      };
      conversations: {
        Row: ConversationRow;
        Insert: Insert<ConversationRow, "participant_ids">;
        Update: Partial<ConversationRow>;
        Relationships: [
          Relation<"conversations_trip_id_fkey", "trip_id", "trips", "id">,
        ];
      };
      messages: {
        Row: MessageRow;
        Insert: Insert<MessageRow, "conversation_id" | "sender_id">;
        Update: Partial<MessageRow>;
        Relationships: [
          Relation<"messages_conversation_id_fkey", "conversation_id", "conversations", "id">,
          Relation<"messages_sender_id_fkey", "sender_id", "profiles", "id">,
        ];
      };
      favorites: {
        Row: FavoriteRow;
        Insert: Insert<FavoriteRow, "user_id" | "favorite_user_id">;
        Update: Partial<FavoriteRow>;
        Relationships: [
          Relation<"favorites_user_id_fkey", "user_id", "profiles", "id">,
          Relation<"favorites_favorite_user_id_fkey", "favorite_user_id", "profiles", "id">,
        ];
      };
      reviews: {
        Row: ReviewRow;
        Insert: Insert<ReviewRow, "reviewer_id" | "driver_id" | "rating">;
        Update: Partial<ReviewRow>;
        Relationships: [
          Relation<"reviews_trip_request_id_fkey", "trip_request_id", "trip_requests", "id">,
          Relation<"reviews_car_invite_id_fkey", "car_invite_id", "car_invites", "id">,
          Relation<"reviews_reviewer_id_fkey", "reviewer_id", "profiles", "id">,
          Relation<"reviews_driver_id_fkey", "driver_id", "profiles", "id">,
        ];
      };
      fuel_prices: {
        Row: FuelPriceRow;
        Insert: Insert<FuelPriceRow, "fuel_type" | "price">;
        Update: Partial<FuelPriceRow>;
        Relationships: [];
      };
      car_invites: {
        Row: CarInviteRow;
        Insert: Insert<CarInviteRow, "trip_id" | "inviter_id" | "requester_id">;
        Update: Partial<CarInviteRow>;
        Relationships: [
          Relation<"car_invites_trip_id_fkey", "trip_id", "trips", "id">,
          Relation<"car_invites_inviter_id_fkey", "inviter_id", "profiles", "id">,
          Relation<"car_invites_requester_id_fkey", "requester_id", "profiles", "id">,
        ];
      };
      user_badges: {
        Row: UserBadgeRow;
        Insert: Insert<UserBadgeRow, "user_id" | "badge_code">;
        Update: Partial<UserBadgeRow>;
        Relationships: [
          Relation<"user_badges_user_id_fkey", "user_id", "profiles", "id">,
        ];
      };
      conversation_reads: {
        Row: ConversationReadRow;
        Insert: Insert<ConversationReadRow, "conversation_id" | "user_id">;
        Update: Partial<ConversationReadRow>;
        Relationships: [
          Relation<"conversation_reads_conversation_id_fkey", "conversation_id", "conversations", "id">,
        ];
      };
    };
    Views: {
      conversation_latest_messages: {
        Row: Pick<MessageRow, "conversation_id" | "id" | "body" | "created_at" | "sender_id">;
        Relationships: [];
      };
      conversation_unread_counts: {
        Row: { conversation_id: string; unread_count: number };
        Relationships: [];
      };
      get_active_route_nodes: {
        Row: { starting_zone: string | null; destination: string | null; users_count: number };
        Relationships: [];
      };
    };
    Functions: {
      accept_trip_request: { Args: { request_id: string }; Returns: string };
      accept_trip_request_series: { Args: { request_id: string }; Returns: undefined };
      complete_expired_trips: { Args: Record<PropertyKey, never>; Returns: number };
      create_car_invite: { Args: { p_trip_id: string }; Returns: string };
      decline_trip_request_series: { Args: { request_id: string }; Returns: undefined };
      get_active_route_nodes: { Args: Record<PropertyKey, never>; Returns: Database["public"]["Views"]["get_active_route_nodes"]["Row"][] };
      mark_conversation_read: { Args: { p_conversation_id: string }; Returns: string };
      refresh_user_badges: { Args: { target_user_id: string }; Returns: undefined };
      request_trip_seat: { Args: { p_trip_id: string }; Returns: string };
      request_trip_series: { Args: { p_trip_id: string }; Returns: string };
      respond_to_car_invite: { Args: { p_invite_id: string; p_status: string }; Returns: undefined };
      update_trip_request: { Args: { request_id: string; next_status: string }; Returns: undefined };
    };
    Enums: {
      car_invite_status: "pending" | "accepted" | "declined";
      destination_name: "Bari Centro" | "Lungomare";
      fuel_type_name: "benzina" | "diesel" | "gpl" | "metano" | "elettrico";
      request_status: "pending" | "accepted" | "declined" | "completed" | "cancelled";
      trip_status: "active" | "cancelled" | "completed";
      trip_type: "offer" | "request";
    };
    CompositeTypes: Record<PropertyKey, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TableInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
