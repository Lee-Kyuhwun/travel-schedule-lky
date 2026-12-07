
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "kansai_spot_candidates": {
                  Row: { id: string; city: string; name_ko: string; name_ja: string; area: string; category: string; google_place_id: string; review_status: string }
                  Insert: { id: string; city: string; name_ko: string; name_ja: string; area: string; category: string; google_place_id: string; review_status?: string }
                  Update: { id?: string; city?: string; name_ko?: string; name_ja?: string; area?: string; category?: string; google_place_id?: string; review_status?: string }
                  Relationships: []
                },
            "kansai_gourmet_catalog": {
                  Row: { id: string; city: string; data: Json }
                  Insert: { id: string; city: string; data: Json }
                  Update: { id?: string; city?: string; data?: Json }
                  Relationships: []
                },
            "japan_shopping_products": {
                  Row: { id: number; data: Json }
                  Insert: { id: number; data: Json }
                  Update: { id?: number; data?: Json }
                  Relationships: []
                },"checklist_items": {
                  Row: {
                    "created_at": string,"done": boolean,"id": string,"position": number,"text": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"position": number,"text": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"position"?: number,"text"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checklist_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_places": {
                  Row: {
                    "collection_id": string,"created_at": string,"saved_place_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"created_at"?: string,"saved_place_id": string
                  }
                  Update: {
                    "collection_id"?: string,"created_at"?: string,"saved_place_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_places_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_places_saved_place_id_fkey"
      columns: ["saved_place_id"]
isOneToOne: false
      referencedRelation: "saved_places"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"curated_place_ids": {
                  Row: {
                    "place_id": string,"resolved_at": string,"spot_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "place_id": string,"resolved_at"?: string,"spot_key": string
                  }
                  Update: {
                    "place_id"?: string,"resolved_at"?: string,"spot_key"?: string
                  }
                  Relationships: [

                  ]
                },"curated_spot_keys": {
                  Row: {
                    "spot_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "spot_key": string
                  }
                  Update: {
                    "spot_key"?: string
                  }
                  Relationships: [

                  ]
                },"discovery_evidence": {
                  Row: {
                    "ad_disclosure": boolean,"ad_status": string,"canonical_url": string,"category": string,"checked_at": string,"claim": string | null,"content_key": string | null,"created_at": string,"engagement": Json | null,"excerpt": string | null,"expires_at": string | null,"external_id": string | null,"id": string,"place_key": string,"platform": string | null,"published_at": string | null,"publisher": string,"source_kind": string,"source_label": string,"source_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_disclosure"?: boolean,"ad_status"?: string,"canonical_url": string,"category": string,"checked_at": string,"claim"?: string | null,"content_key"?: string | null,"created_at"?: string,"engagement"?: Json | null,"excerpt"?: string | null,"expires_at"?: string | null,"external_id"?: string | null,"id"?: string,"place_key": string,"platform"?: string | null,"published_at"?: string | null,"publisher": string,"source_kind": string,"source_label": string,"source_url": string
                  }
                  Update: {
                    "ad_disclosure"?: boolean,"ad_status"?: string,"canonical_url"?: string,"category"?: string,"checked_at"?: string,"claim"?: string | null,"content_key"?: string | null,"created_at"?: string,"engagement"?: Json | null,"excerpt"?: string | null,"expires_at"?: string | null,"external_id"?: string | null,"id"?: string,"place_key"?: string,"platform"?: string | null,"published_at"?: string | null,"publisher"?: string,"source_kind"?: string,"source_label"?: string,"source_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_evidence_place_key_fkey"
      columns: ["place_key"]
isOneToOne: false
      referencedRelation: "discovery_places"
      referencedColumns: ["place_key"]
    }
                  ]
                },"discovery_places": {
                  Row: {
                    "active": boolean,"address": string | null,"area": string,"city": string,"cuisine": string | null,"first_seen_at": string,"geom": unknown,"intro": string,"kind": string,"last_seen_at": string,"lat": number,"lng": number,"name_ja": string | null,"name_ko": string,"opened_at": string | null,"opening_hours": string | null,"osm_id": number | null,"osm_type": string | null,"phone": string | null,"place_key": string,"price_range": string | null,"source_checked_at": string,"source_label": string,"source_license": string,"source_url": string,"tag": string,"website": string | null,"wiki": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"area": string,"city": string,"cuisine"?: string | null,"first_seen_at"?: string,"geom"?: never,"intro": string,"kind": string,"last_seen_at"?: string,"lat": number,"lng": number,"name_ja"?: string | null,"name_ko": string,"opened_at"?: string | null,"opening_hours"?: string | null,"osm_id"?: number | null,"osm_type"?: string | null,"phone"?: string | null,"place_key": string,"price_range"?: string | null,"source_checked_at": string,"source_label": string,"source_license": string,"source_url": string,"tag": string,"website"?: string | null,"wiki"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"area"?: string,"city"?: string,"cuisine"?: string | null,"first_seen_at"?: string,"geom"?: never,"intro"?: string,"kind"?: string,"last_seen_at"?: string,"lat"?: number,"lng"?: number,"name_ja"?: string | null,"name_ko"?: string,"opened_at"?: string | null,"opening_hours"?: string | null,"osm_id"?: number | null,"osm_type"?: string | null,"phone"?: string | null,"place_key"?: string,"price_range"?: string | null,"source_checked_at"?: string,"source_label"?: string,"source_license"?: string,"source_url"?: string,"tag"?: string,"website"?: string | null,"wiki"?: string | null
                  }
                  Relationships: [

                  ]
                },"discovery_runs": {
                  Row: {
                    "errors": NonNullable<Json>,"finished_at": string | null,"id": string,"run_type": string,"started_at": string,"stats": NonNullable<Json>,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "errors"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: string,"run_type": string,"started_at"?: string,"stats"?: NonNullable<Json>,"status": string
                  }
                  Update: {
                    "errors"?: NonNullable<Json>,"finished_at"?: string | null,"id"?: string,"run_type"?: string,"started_at"?: string,"stats"?: NonNullable<Json>,"status"?: string
                  }
                  Relationships: [

                  ]
                },"discovery_sources": {
                  Row: {
                    "city": string | null,"enabled": boolean,"failure_count": number,"items_seen": number,"label": string,"last_attempt_at": string | null,"last_duplicate_count": number,"last_duration_ms": number | null,"last_error": string | null,"last_invalid_count": number,"last_items_seen": number,"last_matched_count": number,"last_new_count": number,"last_status": string | null,"last_success_at": string | null,"next_attempt_at": string | null,"platform": string,"refresh_minutes": number,"retention_days": number,"source_key": string,"success_count": number,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"enabled"?: boolean,"failure_count"?: number,"items_seen"?: number,"label": string,"last_attempt_at"?: string | null,"last_duplicate_count"?: number,"last_duration_ms"?: number | null,"last_error"?: string | null,"last_invalid_count"?: number,"last_items_seen"?: number,"last_matched_count"?: number,"last_new_count"?: number,"last_status"?: string | null,"last_success_at"?: string | null,"next_attempt_at"?: string | null,"platform": string,"refresh_minutes"?: number,"retention_days"?: number,"source_key": string,"success_count"?: number,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "city"?: string | null,"enabled"?: boolean,"failure_count"?: number,"items_seen"?: number,"label"?: string,"last_attempt_at"?: string | null,"last_duplicate_count"?: number,"last_duration_ms"?: number | null,"last_error"?: string | null,"last_invalid_count"?: number,"last_items_seen"?: number,"last_matched_count"?: number,"last_new_count"?: number,"last_status"?: string | null,"last_success_at"?: string | null,"next_attempt_at"?: string | null,"platform"?: string,"refresh_minutes"?: number,"retention_days"?: number,"source_key"?: string,"success_count"?: number,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [

                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"created_at": string,"currency": string,"id": string,"position": number,"spent_on": string,"title": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency": string,"id"?: string,"position": number,"spent_on": string,"title": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"position"?: number,"spent_on"?: string,"title"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"flights": {
                  Row: {
                    "arr_date": string,"arr_time": string,"created_at": string,"dep_date": string,"dep_time": string,"flight_no": string,"from_code": string,"id": string,"position": number,"to_code": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arr_date": string,"arr_time": string,"created_at"?: string,"dep_date": string,"dep_time": string,"flight_no": string,"from_code": string,"id"?: string,"position": number,"to_code": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "arr_date"?: string,"arr_time"?: string,"created_at"?: string,"dep_date"?: string,"dep_time"?: string,"flight_no"?: string,"from_code"?: string,"id"?: string,"position"?: number,"to_code"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flights_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"google_api_blocks": {
                  Row: {
                    "api": string,"blocked_until": string,"reason": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"blocked_until": string,"reason"?: string,"updated_at"?: string
                  }
                  Update: {
                    "api"?: string,"blocked_until"?: string,"reason"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"google_api_events": {
                  Row: {
                    "api": string,"created_at": string,"day": string,"duration_ms": number | null,"error": string | null,"feature": string,"id": string,"outcome": string,"units": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"created_at"?: string,"day": string,"duration_ms"?: number | null,"error"?: string | null,"feature"?: string,"id"?: string,"outcome"?: string,"units"?: number,"user_id"?: string
                  }
                  Update: {
                    "api"?: string,"created_at"?: string,"day"?: string,"duration_ms"?: number | null,"error"?: string | null,"feature"?: string,"id"?: string,"outcome"?: string,"units"?: number,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"google_api_usage": {
                  Row: {
                    "api": string,"blocked": number,"calls": number,"day": string,"errors": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"blocked"?: number,"calls"?: number,"day": string,"errors"?: number,"user_id"?: string
                  }
                  Update: {
                    "api"?: string,"blocked"?: number,"calls"?: number,"day"?: string,"errors"?: number,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"google_api_usage_global": {
                  Row: {
                    "api": string,"blocked": number,"calls": number,"day": string,"errors": number
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"blocked"?: number,"calls"?: number,"day": string,"errors"?: number
                  }
                  Update: {
                    "api"?: string,"blocked"?: number,"calls"?: number,"day"?: string,"errors"?: number
                  }
                  Relationships: [

                  ]
                },"google_api_usage_global_monthly": {
                  Row: {
                    "api": string,"blocked": number,"calls": number,"errors": number,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"blocked"?: number,"calls"?: number,"errors"?: number,"month": string
                  }
                  Update: {
                    "api"?: string,"blocked"?: number,"calls"?: number,"errors"?: number,"month"?: string
                  }
                  Relationships: [

                  ]
                },"google_api_usage_minute": {
                  Row: {
                    "api": string,"calls": number,"minute": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"calls"?: number,"minute": string,"user_id"?: string
                  }
                  Update: {
                    "api"?: string,"calls"?: number,"minute"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"google_api_usage_monthly": {
                  Row: {
                    "api": string,"blocked": number,"calls": number,"errors": number,"month": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"blocked"?: number,"calls"?: number,"errors"?: number,"month": string,"user_id": string
                  }
                  Update: {
                    "api"?: string,"blocked"?: number,"calls"?: number,"errors"?: number,"month"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"google_place_coords": {
                  Row: {
                    "expires_at": string,"fetched_at": string,"lat": number,"lng": number,"place_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"fetched_at"?: string,"lat": number,"lng": number,"place_id": string
                  }
                  Update: {
                    "expires_at"?: string,"fetched_at"?: string,"lat"?: number,"lng"?: number,"place_id"?: string
                  }
                  Relationships: [

                  ]
                },"itinerary_items": {
                  Row: {
                    "alias": string | null,"created_at": string,"day_index": number,"id": string,"kind": string,"memo": string | null,"place_id": string | null,"position": number,"stay_minutes": number | null,"trip_id": string,"updated_at": string,"visit_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string | null,"created_at"?: string,"day_index": number,"id"?: string,"kind": string,"memo"?: string | null,"place_id"?: string | null,"position": number,"stay_minutes"?: number | null,"trip_id": string,"updated_at"?: string,"visit_time"?: string | null
                  }
                  Update: {
                    "alias"?: string | null,"created_at"?: string,"day_index"?: number,"id"?: string,"kind"?: string,"memo"?: string | null,"place_id"?: string | null,"position"?: number,"stay_minutes"?: number | null,"trip_id"?: string,"updated_at"?: string,"visit_time"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "itinerary_items_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "itinerary_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"place_snapshots": {
                  Row: {
                    "address": string | null,"category": string | null,"lat": number | null,"lng": number | null,"name": string | null,"place_id": string,"source": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"category"?: string | null,"lat"?: number | null,"lng"?: number | null,"name"?: string | null,"place_id": string,"source": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "address"?: string | null,"category"?: string | null,"lat"?: number | null,"lng"?: number | null,"name"?: string | null,"place_id"?: string,"source"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "place_snapshots_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    }
                  ]
                },"places": {
                  Row: {
                    "address": string | null,"category": string | null,"created_at": string,"id": string,"lat": number | null,"lng": number | null,"name": string | null,"owner_id": string | null,"provider": string,"provider_place_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"category"?: string | null,"created_at"?: string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"name"?: string | null,"owner_id"?: string | null,"provider": string,"provider_place_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"category"?: string | null,"created_at"?: string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"name"?: string | null,"owner_id"?: string | null,"provider"?: string,"provider_place_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"last_trip_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id": string,"last_trip_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"last_trip_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_trip_fk"
      columns: ["last_trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_places": {
                  Row: {
                    "alias": string | null,"created_at": string,"id": string,"note": string | null,"place_id": string,"position": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"place_id": string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "alias"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"place_id"?: string,"position"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_places_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_items": {
                  Row: {
                    "created_at": string,"done": boolean,"id": string,"image": string | null,"memo": string | null,"position": number,"price_mode": string | null,"price_yen": number | null,"purchased_on": string | null,"qty": number | null,"refund_fee_pct": number | null,"source_label": string | null,"source_url": string | null,"store": string | null,"tax_free": boolean | null,"tax_free_counter": string | null,"tax_rate": number | null,"text": string,"trip_id": string,"updated_at": string,"use_for": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"image"?: string | null,"memo"?: string | null,"position": number,"price_mode"?: string | null,"price_yen"?: number | null,"purchased_on"?: string | null,"qty"?: number | null,"refund_fee_pct"?: number | null,"source_label"?: string | null,"source_url"?: string | null,"store"?: string | null,"tax_free"?: boolean | null,"tax_free_counter"?: string | null,"tax_rate"?: number | null,"text": string,"trip_id": string,"updated_at"?: string,"use_for"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"image"?: string | null,"memo"?: string | null,"position"?: number,"price_mode"?: string | null,"price_yen"?: number | null,"purchased_on"?: string | null,"qty"?: number | null,"refund_fee_pct"?: number | null,"source_label"?: string | null,"source_url"?: string | null,"store"?: string | null,"tax_free"?: boolean | null,"tax_free_counter"?: string | null,"tax_rate"?: number | null,"text"?: string,"trip_id"?: string,"updated_at"?: string,"use_for"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"stays": {
                  Row: {
                    "alias": string | null,"check_in": string,"check_out": string,"created_at": string,"day_indexes": (number)[],"id": string,"place_id": string,"position": number,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string | null,"check_in": string,"check_out": string,"created_at"?: string,"day_indexes"?: (number)[],"id"?: string,"place_id": string,"position": number,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "alias"?: string | null,"check_in"?: string,"check_out"?: string,"created_at"?: string,"day_indexes"?: (number)[],"id"?: string,"place_id"?: string,"position"?: number,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stays_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stays_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"translation_cache": {
                  Row: {
                    "provider": string,"source_hash": string,"source_text": string,"target_text": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "provider"?: string,"source_hash": string,"source_text": string,"target_text": string,"updated_at"?: string
                  }
                  Update: {
                    "provider"?: string,"source_hash"?: string,"source_text"?: string,"target_text"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"trips": {
                  Row: {
                    "city": string,"country": string | null,"created_at": string,"end_date": string,"id": string,"name": string,"start_date": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string,"country"?: string | null,"created_at"?: string,"end_date": string,"id"?: string,"name": string,"start_date": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "city"?: string,"country"?: string | null,"created_at"?: string,"end_date"?: string,"id"?: string,"name"?: string,"start_date"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_custom_place":
{ Args: { "p": Json }; Returns: Json
                           },
"discovery_canonical_url":
{ Args: { "p_url": string }; Returns: string
                           },
"discovery_is_valid_date":
{ Args: { "p_date": string }; Returns: boolean
                           },
"discovery_platform_from_url":
{ Args: { "p_url": string }; Returns: string
                           },
"discovery_sanitize_error":
{ Args: { "p_error": string }; Returns: string
                           },
"fill_place_snapshots_from_catalog":
{ Args: never; Returns: number
                           },
"finish_google_api_event":
{ Args: { "p_error"?: string,"p_event": string,"p_ms"?: number,"p_outcome": string }; Returns: undefined
                           },
"nearby_discovery_places":
{ Args: { "p_east": number,"p_limit"?: number,"p_north": number,"p_south": number,"p_west": number }; Returns: {
              "address": string,"area": string,"city": string,"cuisine": string,"intro": string,"kind": string,"lat": number,"lng": number,"name_ja": string,"name_ko": string,"opening_hours": string,"osm_id": number,"osm_type": string,"phone": string,"place_id": string,"place_key": string,"price_range": string,"source_label": string,"source_url": string,"tag": string,"website": string
            }[]
                           },
"ping":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"prune_google_place_coords":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"record_discovery_source_result":
{ Args: { "p_city": string,"p_duplicate_count": number,"p_duration_ms": number,"p_error": string,"p_invalid_count": number,"p_items_seen": number,"p_label": string,"p_matched_count": number,"p_new_count": number,"p_ok": boolean,"p_platform": string,"p_refresh_minutes": number,"p_retention_days": number,"p_source_key": string,"p_url": string }; Returns: undefined
                           },
"remember_curated_place":
{ Args: { "p_key": string,"p_place_id": string }; Returns: boolean
                           },
"replace_discovery_open_evidence":
{ Args: { "p_city": string,"p_rows": Json }; Returns: number
                           },
"reserve_google_api_call":
{ Args: { "p_api": string,"p_api_daily"?: number,"p_api_minute"?: number,"p_api_monthly"?: number,"p_feature"?: string,"p_global_daily"?: number,"p_global_monthly"?: number,"p_units"?: number,"p_user_daily"?: number,"p_user_minute"?: number,"p_user_monthly"?: number }; Returns: Json
                           },
"save_library":
{ Args: { "p_collections": Json,"p_vault": Json }; Returns: undefined
                           },
"save_place_snapshots":
{ Args: { "p_items": Json }; Returns: number
                           },
"save_trip":
{ Args: { "p": Json }; Returns: undefined
                           },
"upsert_google_place_coords":
{ Args: { "p_items": Json }; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {

          }
        },"public": {
          Enums: {

          }
        }
} as const
