import type { Tables } from "@/types/database";

export type Profile = Tables<"profiles">;
export type Trip = Tables<"trips">;
export type TripRequest = Tables<"trip_requests">;
export type Conversation = Tables<"conversations">;
export type Message = Tables<"messages">;
export type Review = Tables<"reviews">;
export type CarInvite = Tables<"car_invites">;
export type Favorite = Tables<"favorites">;

export type ProfileSummary = Pick<Profile, "id" | "full_name" | "maps_label" | "maps_url">;
export type ChatProfile = Pick<Profile, "id" | "full_name">;

export type TripFeedItem = Pick<
  Trip,
  | "id"
  | "driver_id"
  | "type"
  | "seats_available"
  | "departure_at"
  | "direction"
  | "is_recurring"
  | "recurrence_group_id"
  | "recurrence_days"
  | "recurrence_until"
  | "origin_zone"
  | "destination"
  | "return_departure_at"
  | "distance_km"
  | "price_per_passenger"
  | "maps_url"
  | "maps_label"
> & {
  profiles: ProfileSummary | null;
};

export type TripGroupingFields = Pick<
  Trip,
  | "id"
  | "driver_id"
  | "origin_zone"
  | "destination"
  | "direction"
  | "departure_at"
  | "return_departure_at"
  | "is_recurring"
  | "recurrence_days"
  | "recurrence_until"
  | "recurrence_group_id"
>;

export type TripGroup<T extends TripGroupingFields = TripGroupingFields> = T & {
  groupedTrips: T[];
};

export type TripRequestWithProfile = TripRequest & {
  profiles: Pick<Profile, "full_name"> | null;
};

export type DriverTrip = Trip & {
  trip_requests: TripRequestWithProfile[];
};

export type MessageWithProfile = Message & {
  profiles: Pick<Profile, "full_name"> | null;
};

export type TripWithProfile = Trip & {
  profiles: ProfileSummary | null;
};

export type ConversationPreview = Conversation & {
  trips: Pick<Trip, "origin_zone" | "destination" | "direction" | "departure_at" | "driver_id"> | null;
  last: Pick<Message, "id" | "body" | "created_at" | "sender_id"> | null;
  unread: number;
};

export type ConversationDetail = Conversation & {
  trips: (Trip & {
    profiles: Pick<Profile, "full_name" | "maps_label" | "maps_url"> | null;
  }) | null;
};

export type CarInviteWithTrip = Pick<CarInvite, "status"> & {
  trips: Pick<Trip, "distance_km" | "type" | "status" | "departure_at" | "return_departure_at"> | null;
};

export type PassengerRequestWithTrip = Pick<TripRequest, "seats" | "status"> & {
  trips: Pick<Trip, "distance_km" | "type" | "status" | "return_departure_at"> | null;
};

export type DriverTripBadgeData = Pick<
  Trip,
  "distance_km" | "type" | "return_departure_at" | "status"
> & {
  trip_requests: Pick<TripRequest, "seats" | "status">[];
};

export type ReviewWithProfile = Review & {
  profiles: Pick<Profile, "full_name"> | null;
};

export type ReviewCard = Pick<Review, "id" | "rating" | "tags" | "comment" | "created_at"> & {
  profiles: Pick<Profile, "full_name"> | null;
};

export type DriverReviewCard = ReviewCard & Pick<Review, "reviewer_id">;

export type FavoriteCard = Pick<Favorite, "favorite_user_id"> & {
  profiles: Pick<Profile, "full_name"> | null;
};
