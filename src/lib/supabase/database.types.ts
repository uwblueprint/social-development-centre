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
      admin_notification_seen: {
        Row: {
          person_id: string
          seen_at: string
        }
        Insert: {
          person_id: string
          seen_at?: string
        }
        Update: {
          person_id?: string
          seen_at?: string
        }
        Relationships: []
      }
      admin_notifications: {
        Row: {
          created_at: string
          data: Json
          done_at: string | null
          done_by: string | null
          group_key: string
          id: string
          occurred_at: string
          type: string
        }
        Insert: {
          created_at?: string
          data?: Json
          done_at?: string | null
          done_by?: string | null
          group_key: string
          id?: string
          occurred_at?: string
          type: string
        }
        Update: {
          created_at?: string
          data?: Json
          done_at?: string | null
          done_by?: string | null
          group_key?: string
          id?: string
          occurred_at?: string
          type?: string
        }
        Relationships: []
      }
      admins: {
        Row: {
          added_at: string
          added_by: string | null
          person_id: string
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          person_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admins_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admins_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          id: boolean
          reply_to: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          reply_to?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          reply_to?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      automatic_email_attachments: {
        Row: {
          automatic_email_id: string
          content_type: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          path: string
          size: number
        }
        Insert: {
          automatic_email_id: string
          content_type: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          path: string
          size: number
        }
        Update: {
          automatic_email_id?: string
          content_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          path?: string
          size?: number
        }
        Relationships: [
          {
            foreignKeyName: "automatic_email_attachments_automatic_email_id_fkey"
            columns: ["automatic_email_id"]
            isOneToOne: false
            referencedRelation: "automatic_emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automatic_email_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      automatic_email_test_sends: {
        Row: {
          created_at: string
          id: number
          person_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          person_id: string
        }
        Update: {
          created_at?: string
          id?: never
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automatic_email_test_sends_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      automatic_emails: {
        Row: {
          alert_enabled: boolean
          alert_to: string | null
          alert_when: string
          body: Json
          conditions: Json
          created_at: string
          created_by: string | null
          delay_amount: number
          delay_unit: string
          description: string
          id: string
          mode: string
          name: string
          published_at: string | null
          send_on: string | null
          send_to_unsubscribed: boolean
          split_from_id: string | null
          split_tag_id: string | null
          state: string
          subject: string
          subject_doc: Json
          trigger: string
          trigger_tag_id: string | null
          updated_at: string
        }
        Insert: {
          alert_enabled?: boolean
          alert_to?: string | null
          alert_when?: string
          body?: Json
          conditions?: Json
          created_at?: string
          created_by?: string | null
          delay_amount?: number
          delay_unit?: string
          description?: string
          id?: string
          mode?: string
          name?: string
          published_at?: string | null
          send_on?: string | null
          send_to_unsubscribed?: boolean
          split_from_id?: string | null
          split_tag_id?: string | null
          state?: string
          subject?: string
          subject_doc?: Json
          trigger?: string
          trigger_tag_id?: string | null
          updated_at?: string
        }
        Update: {
          alert_enabled?: boolean
          alert_to?: string | null
          alert_when?: string
          body?: Json
          conditions?: Json
          created_at?: string
          created_by?: string | null
          delay_amount?: number
          delay_unit?: string
          description?: string
          id?: string
          mode?: string
          name?: string
          published_at?: string | null
          send_on?: string | null
          send_to_unsubscribed?: boolean
          split_from_id?: string | null
          split_tag_id?: string | null
          state?: string
          subject?: string
          subject_doc?: Json
          trigger?: string
          trigger_tag_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automatic_emails_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automatic_emails_trigger_tag_id_fkey"
            columns: ["trigger_tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_send_changes_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: false
            referencedRelation: "member_email_history"
            referencedColumns: ["send_id"]
          },
        ]
      }
      email_fallbacks: {
        Row: {
          field: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          field: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          field?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_fallbacks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      email_footer: {
        Row: {
          doc: Json
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          doc: Json
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          doc?: Json
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_footer_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      email_occurrences: {
        Row: {
          automatic_email_id: string
          context: Json
          created_at: string
          due_on: string
          event_at: string
          id: string
          key: string
          missed: boolean
          person_id: string
          resolved_at: string | null
          status: string
          trigger: string
        }
        Insert: {
          automatic_email_id: string
          context?: Json
          created_at?: string
          due_on: string
          event_at: string
          id?: string
          key: string
          missed?: boolean
          person_id: string
          resolved_at?: string | null
          status?: string
          trigger: string
        }
        Update: {
          automatic_email_id?: string
          context?: Json
          created_at?: string
          due_on?: string
          event_at?: string
          id?: string
          key?: string
          missed?: boolean
          person_id?: string
          resolved_at?: string | null
          status?: string
          trigger?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_occurrences_automatic_email_id_fkey"
            columns: ["automatic_email_id"]
            isOneToOne: false
            referencedRelation: "automatic_emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_occurrences_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      email_runs: {
        Row: {
          error: string | null
          failed: number | null
          finished_at: string | null
          forced: boolean
          id: number
          ready: number | null
          run_on: string
          sent: number | null
          started_at: string
        }
        Insert: {
          error?: string | null
          failed?: number | null
          finished_at?: string | null
          forced?: boolean
          id?: never
          ready?: number | null
          run_on?: string
          sent?: number | null
          started_at?: string
        }
        Update: {
          error?: string | null
          failed?: number | null
          finished_at?: string | null
          forced?: boolean
          id?: never
          ready?: number | null
          run_on?: string
          sent?: number | null
          started_at?: string
        }
        Relationships: []
      }
      email_sends: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          attempts: number
          automatic_email_id: string
          body_override: Json | null
          claimed_at: string | null
          created_at: string
          due_on: string
          edited_at: string | null
          edited_by: string | null
          id: string
          last_error: string | null
          not_sent_reason: string | null
          occurrence_id: string
          person_id: string
          provider_message_id: string | null
          sent_at: string | null
          status: string
          subject_override: string | null
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          automatic_email_id: string
          body_override?: Json | null
          claimed_at?: string | null
          created_at?: string
          due_on: string
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          last_error?: string | null
          not_sent_reason?: string | null
          occurrence_id: string
          person_id: string
          provider_message_id?: string | null
          sent_at?: string | null
          status?: string
          subject_override?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          automatic_email_id?: string
          body_override?: Json | null
          claimed_at?: string | null
          created_at?: string
          due_on?: string
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          last_error?: string | null
          not_sent_reason?: string | null
          occurrence_id?: string
          person_id?: string
          provider_message_id?: string | null
          sent_at?: string | null
          status?: string
          subject_override?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_sends_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sends_automatic_email_id_fkey"
            columns: ["automatic_email_id"]
            isOneToOne: false
            referencedRelation: "automatic_emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sends_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sends_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "email_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sends_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_submissions: {
        Row: {
          answers: Json
          created_at: string
          email: string
          first_name: string
          form_source: string | null
          last_name: string
          referral_id: string | null
          submission_id: string
          updated_at: string
        }
        Insert: {
          answers?: Json
          created_at?: string
          email: string
          first_name: string
          form_source?: string | null
          last_name: string
          referral_id?: string | null
          submission_id: string
          updated_at?: string
        }
        Update: {
          answers?: Json
          created_at?: string
          email?: string
          first_name?: string
          form_source?: string | null
          last_name?: string
          referral_id?: string | null
          submission_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intake_submissions_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      join_page: {
        Row: {
          content: Json
          id: boolean
          published_at: string
          published_by: string | null
        }
        Insert: {
          content: Json
          id?: boolean
          published_at?: string
          published_by?: string | null
        }
        Update: {
          content?: Json
          id?: boolean
          published_at?: string
          published_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "join_page_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      page_visits: {
        Row: {
          active_ms: number
          answers: Json
          created_at: string
          first_answer_ms: number | null
          from: string | null
          id: number
          key_id: string | null
          last_answer_ms: number | null
          left_via: string
          page_key: string
          person_id: string
          total_ms: number
          user_found: boolean | null
        }
        Insert: {
          active_ms: number
          answers?: Json
          created_at?: string
          first_answer_ms?: number | null
          from?: string | null
          id?: never
          key_id?: string | null
          last_answer_ms?: number | null
          left_via: string
          page_key: string
          person_id: string
          total_ms: number
          user_found?: boolean | null
        }
        Update: {
          active_ms?: number
          answers?: Json
          created_at?: string
          first_answer_ms?: number | null
          from?: string | null
          id?: never
          key_id?: string | null
          last_answer_ms?: number | null
          left_via?: string
          page_key?: string
          person_id?: string
          total_ms?: number
          user_found?: boolean | null
        }
        Relationships: []
      }
      member_events: {
        Row: {
          at: string
          created_at: string
          id: number
          join_emails: boolean | null
          kind: string
          person_id: string
          referral_id: string | null
          tag_id: string | null
          tag_name: string | null
          tier_id: string | null
          tier_name: string | null
        }
        Insert: {
          at: string
          created_at?: string
          id?: never
          join_emails?: boolean | null
          kind: string
          person_id: string
          referral_id?: string | null
          tag_id?: string | null
          tag_name?: string | null
          tier_id?: string | null
          tier_name?: string | null
        }
        Update: {
          at?: string
          created_at?: string
          id?: never
          join_emails?: boolean | null
          kind?: string
          person_id?: string
          referral_id?: string | null
          tag_id?: string | null
          tag_name?: string | null
          tier_id?: string | null
          tier_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_events_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_events_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      member_note_revisions: {
        Row: {
          body: string
          id: number
          note_id: string
          written_at: string
          written_by: string | null
        }
        Insert: {
          body: string
          id?: never
          note_id: string
          written_at: string
          written_by?: string | null
        }
        Update: {
          body?: string
          id?: never
          note_id?: string
          written_at?: string
          written_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_note_revisions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "member_notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_note_revisions_written_by_fkey"
            columns: ["written_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      member_notes: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          person_id: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          person_id: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          person_id?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notes_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notes_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_cancellations: {
        Row: {
          cancelled_at: string
          cancelled_by: string | null
          email_claimed_at: string | null
          email_settled_at: string | null
          email_superseded: boolean
          ends_at: string | null
          id: string
          joined_at: string
          person_id: string
          reason: string | null
          source: string
          tier_id: string | null
        }
        Insert: {
          cancelled_at?: string
          cancelled_by?: string | null
          email_claimed_at?: string | null
          email_settled_at?: string | null
          email_superseded?: boolean
          ends_at?: string | null
          id?: string
          joined_at: string
          person_id: string
          reason?: string | null
          source: string
          tier_id?: string | null
        }
        Update: {
          cancelled_at?: string
          cancelled_by?: string | null
          email_claimed_at?: string | null
          email_settled_at?: string | null
          email_superseded?: boolean
          ends_at?: string | null
          id?: string
          joined_at?: string
          person_id?: string
          reason?: string | null
          source?: string
          tier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_cancellations_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_cancellations_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_cancellations_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      member_tags: {
        Row: {
          added_at: string
          added_by: string | null
          person_id: string
          position: number | null
          tag_id: string
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          person_id: string
          position?: number | null
          tag_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          person_id?: string
          position?: number | null
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_tags_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_tags_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          ends_at: string
          ends_at_base: string
          join_emails: boolean
          joined_at: string
          person_id: string
          tier_before_manual: string | null
          tier_chosen_at: string | null
          tier_id: string | null
          tier_set_by_manual: boolean
        }
        Insert: {
          created_at?: string
          ends_at?: string
          ends_at_base?: string
          join_emails?: boolean
          joined_at?: string
          person_id: string
          tier_before_manual?: string | null
          tier_chosen_at?: string | null
          tier_id?: string | null
          tier_set_by_manual?: boolean
        }
        Update: {
          created_at?: string
          ends_at?: string
          ends_at_base?: string
          join_emails?: boolean
          joined_at?: string
          person_id?: string
          tier_before_manual?: string | null
          tier_chosen_at?: string | null
          tier_id?: string | null
          tier_set_by_manual?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "memberships_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_changes: {
        Row: {
          action: string
          after: Json | null
          at: string
          before: Json | null
          by_person_id: string | null
          ends_at_after: string | null
          ends_at_before: string | null
          id: number
          payment_id: string
          person_id: string | null
          tier_after: string | null
          tier_before: string | null
          tier_changed: boolean
        }
        Insert: {
          action: string
          after?: Json | null
          at?: string
          before?: Json | null
          by_person_id?: string | null
          ends_at_after?: string | null
          ends_at_before?: string | null
          id?: never
          payment_id: string
          person_id?: string | null
          tier_after?: string | null
          tier_before?: string | null
          tier_changed?: boolean
        }
        Update: {
          action?: string
          after?: Json | null
          at?: string
          before?: Json | null
          by_person_id?: string | null
          ends_at_after?: string | null
          ends_at_before?: string | null
          id?: never
          payment_id?: string
          person_id?: string | null
          tier_after?: string | null
          tier_before?: string | null
          tier_changed?: boolean
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          fee_cents: number | null
          fee_checked_at: string | null
          id: string
          kind: string
          method: string
          needs_review: boolean
          note: string | null
          paid_at: string
          payer_email: string | null
          paypal_transaction_id: string | null
          person_id: string | null
          recorded_by: string | null
          subscription_id: string | null
          tier_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency: string
          fee_cents?: number | null
          fee_checked_at?: string | null
          id?: string
          kind?: string
          method?: string
          needs_review?: boolean
          note?: string | null
          paid_at: string
          payer_email?: string | null
          paypal_transaction_id?: string | null
          person_id?: string | null
          recorded_by?: string | null
          subscription_id?: string | null
          tier_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          fee_cents?: number | null
          fee_checked_at?: string | null
          id?: string
          kind?: string
          method?: string
          needs_review?: boolean
          note?: string | null
          paid_at?: string
          payer_email?: string | null
          paypal_transaction_id?: string | null
          person_id?: string | null
          recorded_by?: string | null
          subscription_id?: string | null
          tier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      paypal_events: {
        Row: {
          error: string | null
          event_type: string
          id: string
          payload: Json
          processed_at: string | null
          received_at: string
          resource_id: string | null
        }
        Insert: {
          error?: string | null
          event_type: string
          id: string
          payload: Json
          processed_at?: string | null
          received_at?: string
          resource_id?: string | null
        }
        Update: {
          error?: string | null
          event_type?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          received_at?: string
          resource_id?: string | null
        }
        Relationships: []
      }
      people: {
        Row: {
          bounce_detail: string | null
          bounced_at: string | null
          created_at: string
          deleted_at: string | null
          email: string
          first_name: string | null
          first_signed_in_at: string | null
          full_name: string | null
          id: string
          last_name: string | null
          last_signed_in_at: string | null
          unsubscribe_reason: string | null
          unsubscribe_token: string
          unsubscribe_why: string | null
          unsubscribed_at: string | null
          user_id: string | null
        }
        Insert: {
          bounce_detail?: string | null
          bounced_at?: string | null
          created_at?: string
          deleted_at?: string | null
          email: string
          first_name?: string | null
          first_signed_in_at?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          last_signed_in_at?: string | null
          unsubscribe_reason?: string | null
          unsubscribe_token?: string
          unsubscribe_why?: string | null
          unsubscribed_at?: string | null
          user_id?: string | null
        }
        Update: {
          bounce_detail?: string | null
          bounced_at?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string
          first_name?: string | null
          first_signed_in_at?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          last_signed_in_at?: string | null
          unsubscribe_reason?: string | null
          unsubscribe_token?: string
          unsubscribe_why?: string | null
          unsubscribed_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      person_edits: {
        Row: {
          at: string
          by_person_id: string | null
          id: number
          kind: string
          moved: Json | null
          person_id: string
          save_id: string
          suppressed_hash: string | null
          suppressed_was: string | null
          undoable: boolean
          was: string
          was_first_name: string | null
          was_last_name: string | null
        }
        Insert: {
          at?: string
          by_person_id?: string | null
          id?: never
          kind: string
          moved?: Json | null
          person_id: string
          save_id: string
          suppressed_hash?: string | null
          suppressed_was?: string | null
          undoable?: boolean
          was: string
          was_first_name?: string | null
          was_last_name?: string | null
        }
        Update: {
          at?: string
          by_person_id?: string | null
          id?: never
          kind?: string
          moved?: Json | null
          person_id?: string
          save_id?: string
          suppressed_hash?: string | null
          suppressed_was?: string | null
          undoable?: boolean
          was?: string
          was_first_name?: string | null
          was_last_name?: string | null
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          invite_asked_at: string | null
          invite_requested_at: string | null
          invite_claimed_at: string | null
          invite_sent_at: string | null
          invite_token: string
          joined_at: string | null
          referred_email: string
          referred_first_name: string | null
          referred_id: string | null
          referred_last_name: string | null
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invite_asked_at?: string | null
          invite_requested_at?: string | null
          invite_claimed_at?: string | null
          invite_sent_at?: string | null
          invite_token?: string
          joined_at?: string | null
          referred_email: string
          referred_first_name?: string | null
          referred_id?: string | null
          referred_last_name?: string | null
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invite_asked_at?: string | null
          invite_requested_at?: string | null
          invite_claimed_at?: string | null
          invite_sent_at?: string | null
          invite_token?: string
          joined_at?: string | null
          referred_email?: string
          referred_first_name?: string | null
          referred_id?: string | null
          referred_last_name?: string | null
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_in_link_requests: {
        Row: {
          created_at: string
          email: string
          id: number
        }
        Insert: {
          created_at?: string
          email: string
          id?: never
        }
        Update: {
          created_at?: string
          email?: string
          id?: never
        }
        Relationships: []
      }
      signup_link_events: {
        Row: {
          at: string
          id: number
          kind: string
          link_id: string
          person_id: string | null
          visit_id: string
        }
        Insert: {
          at?: string
          id?: never
          kind: string
          link_id: string
          person_id?: string | null
          visit_id: string
        }
        Update: {
          at?: string
          id?: never
          kind?: string
          link_id?: string
          person_id?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signup_link_events_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "signup_link_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signup_link_events_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "signup_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signup_link_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancel_at: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          expected_amount_cents: number | null
          failed_attempts: number
          gifts_membership: boolean
          id: string
          last_failed_at: string | null
          next_billing_at: string | null
          paypal_plan_id: string
          paypal_subscription_id: string
          person_id: string | null
          status: string
          tier_id: string | null
          update_token: string
          updated_at: string
        }
        Insert: {
          cancel_at?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          expected_amount_cents?: number | null
          failed_attempts?: number
          gifts_membership?: boolean
          id?: string
          last_failed_at?: string | null
          next_billing_at?: string | null
          paypal_plan_id: string
          paypal_subscription_id: string
          person_id?: string | null
          status?: string
          tier_id?: string | null
          update_token?: string
          updated_at?: string
        }
        Update: {
          cancel_at?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          expected_amount_cents?: number | null
          failed_attempts?: number
          gifts_membership?: boolean
          id?: string
          last_failed_at?: string | null
          next_billing_at?: string | null
          paypal_plan_id?: string
          paypal_subscription_id?: string
          person_id?: string | null
          status?: string
          tier_id?: string | null
          update_token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_links: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "signup_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          at: string
          detail: string | null
          id: number
          kind: string
          person_id: string
        }
        Insert: {
          at?: string
          detail?: string | null
          id?: never
          kind: string
          person_id: string
        }
        Update: {
          at?: string
          detail?: string | null
          id?: never
          kind?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email_hash: string
          reason: string
        }
        Insert: {
          created_at?: string
          email_hash: string
          reason: string
        }
        Update: {
          created_at?: string
          email_hash?: string
          reason?: string
        }
        Relationships: []
      }
      survey_answers: {
        Row: {
          answered_at: string
          labels: Json
          question_id: string
          response_id: string
          value: Json | null
        }
        Insert: {
          answered_at?: string
          labels?: Json
          question_id: string
          response_id: string
          value?: Json | null
        }
        Update: {
          answered_at?: string
          labels?: Json
          question_id?: string
          response_id?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "survey_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_answers_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "survey_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_drafts: {
        Row: {
          intro: string
          based_on: number | null
          questions: Json
          survey_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          intro?: string
          based_on?: number | null
          questions?: Json
          survey_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          intro?: string
          based_on?: number | null
          questions?: Json
          survey_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_drafts_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: true
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_drafts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_events: {
        Row: {
          at: string
          id: number
          invite_id: string | null
          kind: string
          ms: number | null
          question_id: string | null
          response_id: string | null
        }
        Insert: {
          at?: string
          id?: number
          invite_id?: string | null
          kind: string
          ms?: number | null
          question_id?: string | null
          response_id?: string | null
        }
        Update: {
          at?: string
          id?: number
          invite_id?: string | null
          kind?: string
          ms?: number | null
          question_id?: string | null
          response_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_events_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "survey_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_events_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "survey_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_invites: {
        Row: {
          created_at: string
          id: string
          person_id: string
          rate_count: number
          rate_window_at: string | null
          send_id: string | null
          survey_id: string
          token: string
          version_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          person_id: string
          rate_count?: number
          rate_window_at?: string | null
          send_id?: string | null
          survey_id: string
          token?: string
          version_id: string
        }
        Update: {
          created_at?: string
          id?: string
          person_id?: string
          rate_count?: number
          rate_window_at?: string | null
          send_id?: string | null
          survey_id?: string
          token?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_invites_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_send_id_fkey"
            columns: ["send_id"]
            isOneToOne: true
            referencedRelation: "email_sends"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_invites_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "survey_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_questions: {
        Row: {
          created_at: string
          id: string
          survey_id: string
          type: string
        }
        Insert: {
          created_at?: string
          id: string
          survey_id: string
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          survey_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_questions_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_responses: {
        Row: {
          completed_at: string | null
          email: string | null
          first_name: string | null
          id: string
          intake_submission_id: string | null
          invite_id: string | null
          last_activity_at: string
          last_name: string | null
          person_id: string | null
          source: string
          started_at: string
          survey_id: string
          version_id: string
        }
        Insert: {
          completed_at?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          intake_submission_id?: string | null
          invite_id?: string | null
          last_activity_at?: string
          last_name?: string | null
          person_id?: string | null
          source: string
          started_at?: string
          survey_id: string
          version_id: string
        }
        Update: {
          completed_at?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          intake_submission_id?: string | null
          invite_id?: string | null
          last_activity_at?: string
          last_name?: string | null
          person_id?: string | null
          source?: string
          started_at?: string
          survey_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_responses_intake_submission_id_fkey"
            columns: ["intake_submission_id"]
            isOneToOne: true
            referencedRelation: "intake_submissions"
            referencedColumns: ["submission_id"]
          },
          {
            foreignKeyName: "survey_responses_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: true
            referencedRelation: "survey_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "survey_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_versions: {
        Row: {
          intro: string
          id: string
          number: number
          published_at: string
          published_by: string | null
          questions: Json
          survey_id: string
        }
        Insert: {
          intro?: string
          id?: string
          number: number
          published_at?: string
          published_by?: string | null
          questions: Json
          survey_id: string
        }
        Update: {
          intro?: string
          id?: string
          number?: number
          published_at?: string
          published_by?: string | null
          questions?: Json
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_versions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_versions_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      surveys: {
        Row: {
          created_at: string
          id: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          slug?: string
        }
        Relationships: []
      }
      tag_events: {
        Row: {
          at: string
          by_person_id: string | null
          id: number
          kind: string
          person_id: string
          tag_id: string | null
          tag_name: string
        }
        Insert: {
          at?: string
          by_person_id?: string | null
          id?: never
          kind: string
          person_id: string
          tag_id?: string | null
          tag_name: string
        }
        Update: {
          at?: string
          by_person_id?: string | null
          id?: never
          kind?: string
          person_id?: string
          tag_id?: string | null
          tag_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_events_by_person_id_fkey"
            columns: ["by_person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tag_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tag_events_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      member_email_history: {
        Row: {
          automatic_email_id: string | null
          could_not_send: boolean | null
          edited: boolean | null
          email_name: string | null
          not_sent_reason: string | null
          one_off_email_id: string | null
          person_id: string | null
          send_at: string | null
          send_id: string | null
          sent_at: string | null
          started_at: string | null
          started_by: string | null
          started_by_tag: string | null
          status: string | null
          subject: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_sends_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      member_timeline: {
        Row: {
          at: string | null
          body: string | null
          by_person_id: string | null
          edited: boolean | null
          email_status: string | null
          kind: string | null
          note_id: string | null
          person_id: string | null
          referral_id: string | null
          send_id: string | null
          tag_name: string | null
        }
        Relationships: []
      }
      signup_link_counts: {
        Row: {
          clicks: number | null
          created_at: string | null
          id: string | null
          joins: number | null
          name: string | null
          slug: string | null
        }
        Relationships: []
      }
      tier_change_requests: {
        Row: {
          amount_cents: number
          expires_at: string
          id: string
          paypal_plan_id: string
          requested_at: string
          return_token: string
          starts: number
          subscription_id: string
          tier_id: string
          window_started_at: string
        }
        Insert: {
          amount_cents: number
          expires_at?: string
          id?: string
          paypal_plan_id: string
          requested_at?: string
          return_token?: string
          starts?: number
          subscription_id: string
          tier_id: string
          window_started_at?: string
        }
        Update: {
          amount_cents?: number
          expires_at?: string
          id?: string
          paypal_plan_id?: string
          requested_at?: string
          return_token?: string
          starts?: number
          subscription_id?: string
          tier_id?: string
          window_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tier_change_requests_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: true
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tier_change_requests_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_plans: {
        Row: {
          created_at: string
          includes_gift: boolean
          live: boolean
          paypal_plan_id: string
          price_cad: number
          tier_id: string
        }
        Insert: {
          created_at?: string
          includes_gift?: boolean
          live: boolean
          paypal_plan_id: string
          price_cad: number
          tier_id: string
        }
        Update: {
          created_at?: string
          includes_gift?: boolean
          live?: boolean
          paypal_plan_id?: string
          price_cad?: number
          tier_id?: string
        }
        Relationships: []
      }
      tiers: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          created_at: string
          id: string
          name: string
          position: number
          price_cad: number
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          created_at?: string
          id?: string
          name: string
          position: number
          price_cad: number
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          created_at?: string
          id?: string
          name?: string
          position?: number
          price_cad?: number
        }
        Relationships: [
          {
            foreignKeyName: "tiers_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_automatic_email_attachment: {
        Args: { p_email_id: string; p_name: string; p_path: string }
        Returns: string
      }
      admin_alert_digests: {
        Args: never
        Returns: {
          email: string
          first_name: string | null
          notifications: Json
          person_id: string
          since: string
          through: string
        }[]
      }
      admin_alert_settings: { Args: never; Returns: Json }
      record_admin_alert_sent: {
        Args: { p_person_id: string; p_through: string }
        Returns: undefined
      }
      set_admin_alerts: { Args: { p_alerts: Json }; Returns: undefined }
      admin_notifications_new_count: { Args: never; Returns: number }
      admin_notifications_page: {
        Args: { p_before_at?: string; p_before_id?: string; p_limit?: number }
        Returns: {
          data: Json
          id: string
          occurred_at: string
          seen_at: string | null
          type: string
        }[]
      }
      open_admin_notifications: {
        Args: { p_limit?: number }
        Returns: {
          data: Json
          id: string
          occurred_at: string
          seen_at: string | null
          type: string
        }[]
      }
      notify_admins: {
        Args: {
          p_data: Json
          p_group_key: string
          p_occurred_at?: string
          p_reopen?: boolean
          p_type: string
        }
        Returns: string
      }
      refresh_outbox_notifications: {
        Args: { p_today?: string }
        Returns: undefined
      }
      set_admin_notification_done: {
        Args: { p_done: boolean; p_id: string }
        Returns: undefined
      }
      add_tier: {
        Args: { p_name: string; p_price_cad: number }
        Returns: string
      }
      archive_tier: { Args: { p_tier_id: string }; Returns: undefined }
      begin_join: {
        Args: {
          p_email: string
          p_first_name: string
          p_gift?: boolean
          p_last_name: string
          p_paypal_plan_id: string
          p_paypal_subscription_id: string
          p_referral_id?: string
          p_source?: string
          p_tier_id: string
          p_visit_id?: string
        }
        Returns: boolean
      }
      complete_join: {
        Args: { p_next_billing_at?: string; p_paypal_subscription_id: string }
        Returns: string
      }
      gifts_ready: { Args: never; Returns: boolean }
      payments_missing_fee: {
        Args: { p_limit: number }
        Returns: {
          amount_cents: number
          currency: string
          paid_at: string
          paypal_subscription_id: string
          paypal_transaction_id: string
        }[]
      }
      fill_payment_fee: {
        Args: {
          p_currency: string
          p_fee_cents: number
          p_gross_cents: number
          p_paypal_transaction_id: string
        }
        Returns: number
      }
      mark_payment_fees_checked: {
        Args: { p_paypal_transaction_ids: string[] }
        Returns: undefined
      }
      record_gift_money_back: {
        Args: {
          p_amount_cents: number
          p_currency: string
          p_kind: string
          p_paid_at: string
          p_paypal_transaction_id: string
          p_sale_id: string
        }
        Returns: undefined
      }
      record_gift_sale: {
        Args: {
          p_amount_cents: number
          p_currency: string
          p_fee_cents: number | null
          p_paid_at: string
          p_paypal_transaction_id: string
          p_subscription_id: string
        }
        Returns: undefined
      }
      join_referrer: { Args: { p_referral_id: string }; Returns: string }
      choose_tier: { Args: { p_tier_id: string }; Returns: string }
      list_offered_tiers: {
        Args: never
        Returns: { id: string; name: string; price_cad: number }[]
      }
      my_tier_id: { Args: never; Returns: string }
      reorder_tiers: { Args: { p_ids: string[] }; Returns: undefined }
      tier_members: {
        Args: { p_tier_id: string }
        Returns: { email: string; full_name: string; person_id: string }[]
      }
      update_tier: {
        Args: { p_name: string; p_price_cad: number; p_tier_id: string }
        Returns: string
      }
      add_admin: {
        Args: { p_email: string; p_full_name: string }
        Returns: boolean
      }
      add_member: {
        Args: {
          p_email: string
          p_first_name?: string
          p_full_name: string
          p_join_emails?: boolean
          p_joined_at?: string
          p_last_name?: string
        }
        Returns: string
      }
      add_members: {
        Args: { p_join_emails?: boolean; p_joined_at?: string; p_members: Json }
        Returns: {
          email: string
          result: string
        }[]
      }
      add_note: {
        Args: { p_body: string; p_person_id: string }
        Returns: string
      }
      add_referral: {
        Args: { p_email: string; p_full_name?: string; p_referrer_id: string }
        Returns: string
      }
      admin_signed_in_at: { Args: never; Returns: string }
      apply_suppression: { Args: { p_person_id: string }; Returns: undefined }
      can_email: { Args: { p_person_id: string }; Returns: boolean }
      can_sign_in: {
        Args: { p_email: string; p_portal: string }
        Returns: boolean
      }
      cancellation_email_covered: {
        Args: { p_cancellation_id: string }
        Returns: boolean
      }
      create_signup_link: {
        Args: { p_name: string; p_slug: string }
        Returns: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          slug: string
        }
      }
      create_new_tag: { Args: { p_name: string }; Returns: string | null }
      create_tag: { Args: { p_name: string }; Returns: string }
      current_person_id: { Args: never; Returns: string }
      delete_note: { Args: { p_note_id: string }; Returns: undefined }
      delete_people: { Args: { p_person_ids: string[] }; Returns: number }
      delete_payment: { Args: { p_payment_id: string }; Returns: string }
      record_manual_payment: {
        Args: {
          p_amount_cents: number
          p_method: string
          p_note: string | null
          p_paid_on: string
          p_person_id: string
          p_tier_id: string | null
        }
        Returns: string
      }
      update_payment: {
        Args: {
          p_amount_cents: number
          p_method: string
          p_note?: string | null
          p_paid_on: string
          p_payment_id: string
          p_tier_id: string | null
          p_was?: Json | null
        }
        Returns: string
      }
      delete_tag: { Args: { p_tag_id: string }; Returns: string }
      edit_note: {
        Args: { p_body: string; p_note_id: string }
        Returns: undefined
      }
      email_hash: { Args: { p_email: string }; Returns: string }
      import_unsubscribes: {
        Args: { p_emails: string[] }
        Returns: {
          already: number
          remembered: number
          unsubscribed: number
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      get_join_page: { Args: never; Returns: Json }
      get_reply_to: { Args: never; Returns: string | null }
      give_unsubscribe_reason: {
        Args: { p_reason: string; p_token: string }
        Returns: boolean
      }
      join_page_content_valid: { Args: { p_content: Json }; Returns: boolean }
      join_page_version: { Args: never; Returns: string }
      join_page_item_valid: {
        Args: { p_description_max: number; p_item: Json }
        Returns: boolean
      }
      publish_join_page: {
        Args: { p_content: Json; p_tiers?: Json; p_version?: string }
        Returns: Json
      }
      recheck_member: { Args: { p_person_id: string }; Returns: undefined }
      record_email_event: {
        Args: { p_detail?: string; p_email: string; p_kind: string }
        Returns: undefined
      }
      record_sign_in: { Args: never; Returns: boolean }
      record_intake_page_visit: {
        Args: {
          p_active_ms: number
          p_answers: Json
          p_first_answer_ms: number | null
          p_from: string
          p_key_id: string | null
          p_last_answer_ms: number | null
          p_left_via: string
          p_page_key: string
          p_person_id: string
          p_total_ms: number
        }
        Returns: undefined
      }
      claim_cancellation_emails: {
        Args: { p_limit?: number }
        Returns: {
          cancellation_id: string
          first_name: string
          to_email: string
          unsubscribe_token: string
          unsubscribed: boolean
        }[]
      }
      mark_cancellation_email_sent: { Args: { p_cancellation_id: string }; Returns: undefined }
      claim_referral_invites: {
        Args: { p_limit?: number }
        Returns: {
          friend_email: string
          invite_token: string
          referral_id: string
          referrer_first_name: string
          referrer_name: string
        }[]
      }
      mark_referral_invite_sent: { Args: { p_referral_id: string }; Returns: undefined }
      refer_friend: {
        Args: {
          p_email: string
          p_full_name: string
          p_send_email: boolean
          p_token: string
        }
        Returns: {
          friend_name: string
          referral_id: string
          referred_on: string
          status: string
        }[]
      }
      referral_page: { Args: { p_token: string }; Returns: { first_name: string }[] }
      record_signup_link_click: {
        Args: { p_source: string; p_visit_id: string }
        Returns: undefined
      }
      record_signup_link_join: {
        Args: { p_source: string; p_visit_id: string }
        Returns: undefined
      }
      remove_admin: { Args: { p_person_id: string }; Returns: string }
      remove_member: { Args: { p_person_id: string }; Returns: undefined }
      rename_tag: {
        Args: { p_name: string; p_tag_id: string }
        Returns: string
      }
      renew_membership: {
        Args: { p_ends_at: string; p_person_id: string }
        Returns: undefined
      }
      resubscribe_by_token: { Args: { p_token: string }; Returns: string }
      set_member_tag_order: { Args: { p_person_id: string; p_tag_ids: string[] }; Returns: string }
      set_tag_color: { Args: { p_color: string; p_tag_id: string }; Returns: string }
      set_membership_end: {
        Args: { p_ends_at: string; p_person_id: string }
        Returns: undefined
      }
      sign_in_link_allowed: { Args: { p_email: string }; Returns: boolean }
      split_name: {
        Args: { p_full_name: string }
        Returns: Record<string, unknown>
      }
      submit_intake: {
        Args: {
          p_answers: Json
          p_email: string
          p_first_name: string
          p_form_source: string
          p_last_name: string
          p_referral_id?: string
          p_submission_id: string
        }
        Returns: undefined
      }
      tag_members: {
        Args: { p_person_ids: string[]; p_tag_id: string }
        Returns: number
      }
      tag_people_counts: {
        Args: never
        Returns: {
          people: number
          tag_id: string
        }[]
      }
      unsubscribe_by_token: { Args: { p_token: string }; Returns: string }
      unsubscribe_member: { Args: { p_person_id: string }; Returns: undefined }
      untag_members: {
        Args: { p_person_ids: string[]; p_tag_id: string }
        Returns: number
      }
      trim_ws: { Args: { p_text: string }; Returns: string }
      undo_person_update: {
        Args: { p_email: string; p_first_name: string; p_last_name: string; p_person_id: string }
        Returns: string
      }
      update_own_name: {
        Args: { p_first_name: string; p_last_name: string }
        Returns: undefined
      }
      update_person: {
        Args: {
          p_email: string
          p_first_name: string
          p_last_name: string
          p_person_id: string
          p_was_email: string
          p_was_first_name: string
          p_was_last_name: string
        }
        Returns: string
      }
      usable_email: { Args: { p_email: string }; Returns: boolean }
      assign_payment: {
        Args: { p_payment_id: string; p_person_id: string }
        Returns: undefined
      }
      end_paid_membership: {
        Args: { p_cancelled_by?: string; p_reason?: string; p_source?: string; p_subscription_id: string }
        Returns: undefined
      }
      apply_tier_change: {
        Args: { p_amount_cents: number; p_currency: string; p_subscription_id: string }
        Returns: boolean
      }
      pay_less_offer: { Args: { p_token: string }; Returns: Json }
      request_tier_change: {
        Args: { p_paypal_plan_id: string; p_tier_id: string; p_token: string }
        Returns: Json
      }
      tier_change_return: { Args: { p_return_token: string }; Returns: Json }
      cancel_by_token: { Args: { p_reason?: string; p_token: string }; Returns: string }
      expire_memberships: { Args: { p_limit?: number }; Returns: number }
      membership_can_expire: { Args: { p_person_id: string }; Returns: boolean }
      membership_expiry_due: { Args: { p_ends_at: string; p_now?: string }; Returns: boolean }
      cancel_memberships: { Args: { p_person_ids: string[] }; Returns: number }
      approve_send: {
        Args: { p_occurrence_id: string; p_person_id: string }
        Returns: undefined
      }
      approve_sends: {
        Args: { p_items: Json }
        Returns: { occurrence_id: string; person_id: string; result: string }[]
      }
      assert_in_outbox: {
        Args: { p_occurrence_id: string; p_person_id: string }
        Returns: undefined
      }
      automatic_email_test_allowed: { Args: never; Returns: boolean }
      automatic_email_due_on: {
        Args: { p_amount: number; p_event_at: string; p_unit: string }
        Returns: string
      }
      automatic_email_eligible: {
        Args: { p_email_id: string }
        Returns: {
          email: string
          full_name: string
          person_id: string
        }[]
      }
      automatic_email_matches: {
        Args: { p_email_id: string; p_person_id: string }
        Returns: boolean
      }
      create_automatic_email: { Args: never; Returns: string }
      duplicate_automatic_email: { Args: { p_id: string }; Returns: string }
      edit_send: {
        Args: {
          p_body: Json | null
          p_occurrence_id: string
          p_person_id: string
          p_subject: string | null
        }
        Returns: undefined
      }
      email_deliveries: {
        Args: never
        Returns: {
          body: Json
          can_refer: boolean
          fields: Json
          send_id: string
          subject: string
          subject_doc: Json
          to_email: string
          unsubscribe_token: string
        }[]
      }
      claim_sends: {
        Args: { p_limit: number }
        Returns: {
          body: Json
          can_refer: boolean
          fields: Json
          send_id: string
          subject: string
          subject_doc: Json
          to_email: string
          unsubscribe_token: string
        }[]
      }
      email_doc_is_empty: { Args: { p_doc: Json }; Returns: boolean }
      email_field_available: {
        Args: { p_id: string; p_trigger: string }
        Returns: boolean
      }
      email_personalized_ids: { Args: { p_doc: Json }; Returns: string[] }
      finish_split: { Args: { p_id: string }; Returns: string }
      finish_email_run: {
        Args: { p_failed: number; p_id: number; p_ready: number; p_sent: number }
        Returns: undefined
      }
      fail_email_run: {
        Args: {
          p_error: string
          p_failed?: number
          p_id: number
          p_ready?: number
          p_sent?: number
        }
        Returns: undefined
      }
      outbox_calendar: {
        Args: { p_from: string; p_to: string }
        Returns: { day: string; not_sent: number; sent: number }[]
      }
      outbox_member: {
        Args: { p_occurrence_id: string; p_person_id: string }
        Returns: {
          automatic_email_id: string
          conditions: Json
          delay_amount: number
          delay_unit: string
          due_on: string
          email: string
          email_name: string
          event_at: string
          first_name: string | null
          full_name: string
          joined_at: string | null
          last_name: string | null
          matched_tags: { never: string[]; only: string[]; require: string[] }
          mode: string
          other_sends: {
            automatic_email_id: string
            email_name: string
            occurrence_id: string
            on: string
            status: string
          }[]
          person_id: string
          tags: { id: string; name: string }[]
          trigger: string
          trigger_tag_id: string | null
          trigger_tag_name: string | null
        }[]
      }
      outbox_not_sent: {
        Args: { p_days?: number }
        Returns: {
          automatic_email_id: string
          email: string
          email_name: string
          first_name: string | null
          full_name: string
          last_name: string | null
          person_id: string
          subject: string
          subject_doc: Json
          body: Json
          tags: { id: string; name: string }[]
          attempts: number
          due_on: string
          failed_at: string
          last_error: string | null
          occurrence_id: string
          reason: string
          send_id: string
        }[]
      }
      outbox_upcoming: {
        Args: { p_days?: number }
        Returns: {
          automatic_email_id: string
          email: string
          email_name: string
          first_name: string | null
          full_name: string
          last_name: string | null
          person_id: string
          subject: string
          subject_doc: Json
          body: Json
          tags: { id: string; name: string }[]
          due_on: string
          edited: boolean
          missed: boolean
          occurrence_id: string
          status: string
        }[]
      }
      person_tags: { Args: { p_person_id: string }; Returns: Json }
      prepare_due_sends: { Args: { p_today?: string }; Returns: number }
      publish_automatic_email: { Args: { p_id: string }; Returns: string[] }
      queue_date_occurrences: {
        Args: { p_email_id: string; p_person_id: string }
        Returns: undefined
      }
      queue_occurrences: {
        Args: {
          p_context: Json
          p_event_at: string
          p_key: string
          p_person_id: string
          p_tag_id: string
          p_triggers: string[]
        }
        Returns: undefined
      }
      remove_automatic_email_attachment: { Args: { p_id: string }; Returns: string }
      record_send_result: {
        Args: {
          p_error: string | null
          p_provider_message_id: string | null
          p_send_id: string
        }
        Returns: undefined
      }
      remove_send: {
        Args: { p_occurrence_id: string; p_person_id: string }
        Returns: undefined
      }
      remove_sends: {
        Args: { p_items: Json }
        Returns: { occurrence_id: string; person_id: string; result: string }[]
      }
      restore_automatic_email: { Args: { p_id: string }; Returns: undefined }
      save_automatic_email: {
        Args: { p_id: string; p_patch: Json }
        Returns: undefined
      }
      set_email_fallback: {
        Args: { p_field: string; p_value: string }
        Returns: undefined
      }
      set_email_footer: { Args: { p_doc: Json }; Returns: undefined }
      set_reply_to: { Args: { p_email: string }; Returns: undefined }
      split_automatic_email: { Args: { p_id: string; p_tag_id: string }; Returns: string }
      start_email_run: { Args: { p_forced: boolean }; Returns: number }
      toronto_today: { Args: never; Returns: string }
      trash_automatic_email: { Args: { p_id: string }; Returns: undefined }
      unpublish_automatic_email: { Args: { p_id: string }; Returns: undefined }
      create_survey_invites: { Args: never; Returns: number }
      discard_survey_draft: { Args: never; Returns: undefined }
      publish_survey_draft: { Args: never; Returns: number }
      save_survey_draft: { Args: { p_intro?: string; p_questions: Json }; Returns: string }
      survey_answers_insights: {
        Args: { p_period: string; p_tag: string | null; p_version: number | null }
        Returns: Json
      }
      survey_editor: { Args: never; Returns: Json }
      survey_finish: { Args: { p_token: string }; Returns: undefined }
      survey_open: { Args: { p_token: string }; Returns: Json }
      survey_person_responses: { Args: { p_person_id: string }; Returns: Json }
      survey_question_health: { Args: never; Returns: Json }
      survey_response: { Args: { p_id: string }; Returns: Json }
      survey_responses_list: {
        Args: {
          p_choice: string | null
          p_left_at: string | null
          p_limit: number
          p_nth: number | null
          p_offset: number
          p_period: string
          p_question: string | null
          p_status: string | null
          p_tag: string | null
          p_version: number | null
        }
        Returns: Json
      }
      survey_save_answer: {
        Args: { p_ms: number | null; p_question_id: string; p_token: string; p_value: Json | null }
        Returns: undefined
      }
      survey_sends_insights: {
        Args: { p_period: string; p_tag: string | null; p_version: number | null }
        Returns: Json
      }
      survey_view_question: { Args: { p_question_id: string; p_token: string }; Returns: undefined }
      validate_conditions: { Args: { p: Json }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
