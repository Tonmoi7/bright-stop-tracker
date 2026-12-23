export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      alerts: {
        Row: {
          bus_id: string | null
          created_at: string
          id: string
          kind: string
          message: string | null
          resolved: boolean
          school_id: string
          trip_id: string | null
        }
        ComputedFields: never
        Insert: {
          bus_id?: string | null
          created_at?: string
          id?: string
          kind: string
          message?: string | null
          resolved?: boolean
          school_id: string
          trip_id?: string | null
        }
        Update: {
          bus_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          message?: string | null
          resolved?: boolean
          school_id?: string
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alerts_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          id: string
          school_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          school_id: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          school_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          entity: string | null
          entity_id: string | null
          id: number
          school_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: never
          school_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: never
          school_id?: string | null
        }
        Relationships: []
      }
      boarding_events: {
        Row: {
          bus_id: string | null
          event: Database["public"]["Enums"]["boarding_event_type"]
          id: string
          method: string
          occurred_at: string
          recorded_by: string | null
          request_id: string
          student_id: string
          trip_id: string | null
        }
        Insert: {
          bus_id?: string | null
          event: Database["public"]["Enums"]["boarding_event_type"]
          id?: string
          method?: string
          occurred_at?: string
          recorded_by?: string | null
          request_id?: string
          student_id: string
          trip_id?: string | null
        }
        Update: {
          bus_id?: string | null
          event?: Database["public"]["Enums"]["boarding_event_type"]
          id?: string
          method?: string
          occurred_at?: string
          recorded_by?: string | null
          request_id?: string
          student_id?: string
          trip_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boarding_events_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boarding_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boarding_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      bus_locations: {
        Row: {
          bus_id: string
          heading: number | null
          id: number
          lat: number
          lng: number
          recorded_at: string
          speed: number | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          bus_id: string
          heading?: number | null
          id?: never
          lat: number
          lng: number
          recorded_at?: string
          speed?: number | null
          trip_id: string
        }
        Update: {
          bus_id?: string
          heading?: number | null
          id?: never
          lat?: number
          lng?: number
          recorded_at?: string
          speed?: number | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bus_locations_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bus_locations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      buses: {
        Row: {
          attendant_name: string | null
          attendant_phone: string | null
          bus_number: string
          capacity: number
          created_at: string
          driver_id: string | null
          id: string
          model: string | null
          registration_number: string
          route_id: string | null
          school_id: string
          speed_limit_kmh: number
        }
        ComputedFields: never
        Insert: {
          attendant_name?: string | null
          attendant_phone?: string | null
          bus_number: string
          capacity?: number
          created_at?: string
          driver_id?: string | null
          id?: string
          model?: string | null
          registration_number: string
          route_id?: string | null
          school_id: string
          speed_limit_kmh?: number
        }
        Update: {
          attendant_name?: string | null
          attendant_phone?: string | null
          bus_number?: string
          capacity?: number
          created_at?: string
          driver_id?: string | null
          id?: string
          model?: string | null
          registration_number?: string
          route_id?: string | null
          school_id?: string
          speed_limit_kmh?: number
        }
        Relationships: [
          {
            foreignKeyName: "buses_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buses_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_records: {
        Row: {
          bus_id: string
          cost: number | null
          created_at: string
          description: string
          id: string
          next_due: string | null
          service_date: string
        }
        ComputedFields: never
        Insert: {
          bus_id: string
          cost?: number | null
          created_at?: string
          description: string
          id?: string
          next_due?: string | null
          service_date?: string
        }
        Update: {
          bus_id?: string
          cost?: number | null
          created_at?: string
          description?: string
          id?: string
          next_due?: string | null
          service_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_records_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          read_at: string | null
          severity: string
          student_id: string | null
          title: string
          trip_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          severity?: string
          student_id?: string | null
          title: string
          trip_id?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          severity?: string
          student_id?: string | null
          title?: string
          trip_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          licence_expiry: string | null
          licence_number: string | null
          location_consent: boolean
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          licence_expiry?: string | null
          licence_number?: string | null
          location_consent?: boolean
          phone?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          licence_expiry?: string | null
          licence_number?: string | null
          location_consent?: boolean
          phone?: string | null
        }
        Relationships: []
      }
      routes: {
        Row: {
          created_at: string
          distance_km: number | null
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_km?: number | null
          id?: string
          name: string
          school_id: string
        }
        Update: {
          created_at?: string
          distance_km?: number | null
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          address: string | null
          billing_cycle: string
          brand_color: string | null
          created_at: string
          email: string | null
          geofence_m: number
          id: string
          is_demo: boolean
          lat: number
          lng: number
          name: string
          phone: string | null
          plan: string
          status: string
          trial_ends_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          billing_cycle?: string
          brand_color?: string | null
          created_at?: string
          email?: string | null
          geofence_m?: number
          id?: string
          is_demo?: boolean
          lat?: number
          lng?: number
          name: string
          phone?: string | null
          plan?: string
          status?: string
          trial_ends_at?: string | null
        }
        Update: {
          address?: string | null
          billing_cycle?: string
          brand_color?: string | null
          created_at?: string
          email?: string | null
          geofence_m?: number
          id?: string
          is_demo?: boolean
          lat?: number
          lng?: number
          name?: string
          phone?: string | null
          plan?: string
          status?: string
          trial_ends_at?: string | null
        }
        Relationships: []
      }
      stops: {
        Row: {
          afternoon_time: string | null
          geofence_m: number
          id: string
          lat: number
          lng: number
          morning_time: string | null
          name: string
          route_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          afternoon_time?: string | null
          geofence_m?: number
          id?: string
          lat: number
          lng: number
          morning_time?: string | null
          name: string
          route_id: string
          seq?: number
        }
        Update: {
          afternoon_time?: string | null
          geofence_m?: number
          id?: string
          lat?: number
          lng?: number
          morning_time?: string | null
          name?: string
          route_id?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "stops_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      student_guardians: {
        Row: {
          id: string
          parent_id: string
          relation: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          parent_id: string
          relation?: string | null
          student_id: string
        }
        Update: {
          id?: string
          parent_id?: string
          relation?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_guardians_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          bus_id: string | null
          class_name: string | null
          created_at: string
          drop_stop_id: string | null
          full_name: string
          id: string
          photo_path: string | null
          pickup_stop_id: string | null
          qr_token: string
          school_id: string
          section: string | null
          student_code: string
        }
        ComputedFields: never
        Insert: {
          bus_id?: string | null
          class_name?: string | null
          created_at?: string
          drop_stop_id?: string | null
          full_name: string
          id?: string
          photo_path?: string | null
          pickup_stop_id?: string | null
          qr_token?: string
          school_id: string
          section?: string | null
          student_code: string
        }
        Update: {
          bus_id?: string | null
          class_name?: string | null
          created_at?: string
          drop_stop_id?: string | null
          full_name?: string
          id?: string
          photo_path?: string | null
          pickup_stop_id?: string | null
          qr_token?: string
          school_id?: string
          section?: string | null
          student_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_drop_stop_id_fkey"
            columns: ["drop_stop_id"]
            isOneToOne: false
            referencedRelation: "stops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_pickup_stop_id_fkey"
            columns: ["pickup_stop_id"]
            isOneToOne: false
            referencedRelation: "stops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      support_requests: {
        Row: {
          created_at: string
          id: string
          kind: string
          message: string | null
          school_id: string | null
          status: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          message?: string | null
          school_id?: string | null
          status?: string
          subject: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          message?: string | null
          school_id?: string | null
          status?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          bus_id: string
          delay_reason: string | null
          direction: string
          driver_id: string
          ended_at: string | null
          id: string
          last_heading: number | null
          last_lat: number | null
          last_lng: number | null
          last_speed: number | null
          last_update_at: string | null
          next_stop_seq: number
          route_id: string | null
          started_at: string
          status: Database["public"]["Enums"]["trip_status"]
        }
        ComputedFields: never
        Insert: {
          bus_id: string
          delay_reason?: string | null
          direction?: string
          driver_id: string
          ended_at?: string | null
          id?: string
          last_heading?: number | null
          last_lat?: number | null
          last_lng?: number | null
          last_speed?: number | null
          last_update_at?: string | null
          next_stop_seq?: number
          route_id?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["trip_status"]
        }
        Update: {
          bus_id?: string
          delay_reason?: string | null
          direction?: string
          driver_id?: string
          ended_at?: string | null
          id?: string
          last_heading?: number | null
          last_lat?: number | null
          last_lng?: number | null
          last_speed?: number | null
          last_update_at?: string | null
          next_stop_seq?: number
          route_id?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["trip_status"]
        }
        Relationships: [
          {
            foreignKeyName: "trips_bus_id_fkey"
            columns: ["bus_id"]
            isOneToOne: false
            referencedRelation: "buses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          school_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          school_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_config: {
        Row: {
          account_state: string
          enabled: boolean
          id: boolean
          template_name: string
          template_status: string
        }
        ComputedFields: never
        Insert: {
          account_state?: string
          enabled?: boolean
          id?: boolean
          template_name?: string
          template_status?: string
        }
        Update: {
          account_state?: string
          enabled?: boolean
          id?: boolean
          template_name?: string
          template_status?: string
        }
        Relationships: []
      }
      whatsapp_outbox: {
        Row: {
          alert_label: string
          attempted_at: string | null
          created_at: string
          error: Json | null
          id: string
          notification_id: string | null
          provider_id: string | null
          recipient: string
          school_id: string | null
          state: string
          status_times: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_label: string
          attempted_at?: string | null
          created_at?: string
          error?: Json | null
          id?: string
          notification_id?: string | null
          provider_id?: string | null
          recipient: string
          school_id?: string | null
          state?: string
          status_times?: NonNullable<Json>
          user_id: string
        }
        Update: {
          alert_label?: string
          attempted_at?: string | null
          created_at?: string
          error?: Json | null
          id?: string
          notification_id?: string | null
          provider_id?: string | null
          recipient?: string
          school_id?: string | null
          state?: string
          status_times?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_outbox_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_preferences: {
        Row: {
          consent_at: string
          enabled: boolean
          phone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_at?: string
          enabled?: boolean
          phone: string
          user_id: string
        }
        Update: {
          consent_at?: string
          enabled?: boolean
          phone?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_status_events: {
        Row: {
          delivery_id: string
          errors: Json | null
          occurred_at: string | null
          ordinal: number
          provider_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          delivery_id: string
          errors?: Json | null
          occurred_at?: string | null
          ordinal: number
          provider_id: string
          state: string
        }
        Update: {
          delivery_id?: string
          errors?: Json | null
          occurred_at?: string | null
          ordinal?: number
          provider_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_status_events_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_webhook_events"
            referencedColumns: ["delivery_id"]
          },
        ]
      }
      whatsapp_webhook_events: {
        Row: {
          delivery_id: string
          event: string
          last_attempt_at: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          delivery_id: string
          event: string
          last_attempt_at?: string | null
          payload: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Update: {
          delivery_id?: string
          event?: string
          last_attempt_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bus_school: { Args: { _bus_id: string }; Returns: string }
      can_see_route: {
        Args: { _route_id: string; _user_id: string }
        Returns: boolean
      }
      claim_whatsapp: {
        Args: { _school_id?: string; _user_id?: string }
        Returns: {
          alert_label: string
          attempted_at: string | null
          created_at: string
          error: Json | null
          id: string
          notification_id: string | null
          provider_id: string | null
          recipient: string
          school_id: string | null
          state: string
          status_times: NonNullable<Json>
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "whatsapp_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      haversine_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      is_bus_driver: {
        Args: { _bus_id: string; _user_id: string }
        Returns: boolean
      }
      is_guardian: {
        Args: { _student_id: string; _user_id: string }
        Returns: boolean
      }
      is_school_admin: {
        Args: { _school_id: string; _user_id: string }
        Returns: boolean
      }
      is_school_member: {
        Args: { _school_id: string; _user_id: string }
        Returns: boolean
      }
      join_demo: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      notify_bus_parents: {
        Args: {
          _body: string
          _bus_id: string
          _kind: string
          _severity?: string
          _title: string
          _trip_id: string
        }
        Returns: undefined
      }
      notify_student_parents: {
        Args: {
          _body: string
          _kind: string
          _severity?: string
          _student_id: string
          _title: string
          _trip_id: string
        }
        Returns: undefined
      }
      parent_can_see_bus: {
        Args: { _bus_id: string; _user_id: string }
        Returns: boolean
      }
      process_whatsapp_event: {
        Args: { _delivery: string }
        Returns: undefined
      }
      raise_sos: {
        Args: { _bus_id: string; _message: string }
        Returns: undefined
      }
      reconcile_whatsapp: { Args: { _provider_id: string }; Returns: undefined }
      record_boarding: {
        Args: {
          _request_id: string
          _qr_token: string
          _student_id: string
          _event: Database["public"]["Enums"]["boarding_event_type"]
          _method?: string
          _occurred_at?: string
        }
        Returns: Json
      }
      recover_whatsapp_events: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      route_school: { Args: { _route_id: string }; Returns: string }
      student_school: { Args: { _student_id: string }; Returns: string }
    }
    Enums: {
      app_role: "super_admin" | "school_admin" | "driver" | "parent"
      boarding_event_type: "boarded" | "dropped" | "absent"
      trip_status:
        | "not_started"
        | "on_route"
        | "approaching_pickup"
        | "student_picked_up"
        | "approaching_school"
        | "reached_school"
        | "returning_home"
        | "completed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "school_admin", "driver", "parent"],
      boarding_event_type: ["boarded", "dropped", "absent"],
      trip_status: [
        "not_started",
        "on_route",
        "approaching_pickup",
        "student_picked_up",
        "approaching_school",
        "reached_school",
        "returning_home",
        "completed",
      ],
    },
  },
} as const
