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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          actor_id: string | null
          body: string | null
          created_at: string
          customer_id: string | null
          id: string
          lead_id: string | null
          occurred_at: string
          subject: string
          type: Database["public"]["Enums"]["activity_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          lead_id?: string | null
          occurred_at?: string
          subject: string
          type?: Database["public"]["Enums"]["activity_type"]
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          lead_id?: string | null
          occurred_at?: string
          subject?: string
          type?: Database["public"]["Enums"]["activity_type"]
        }
        Relationships: [
          {
            foreignKeyName: "activities_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      appointment_notifications: {
        Row: {
          appointment_id: string | null
          created_at: string
          error_message: string | null
          id: string
          lead_id: string | null
          provider_message_id: string | null
          recipient_email: string
          recipient_name: string | null
          sent_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string | null
          provider_message_id?: string | null
          recipient_email: string
          recipient_name?: string | null
          sent_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          recipient_name?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_notifications_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          assigned_to: string | null
          attendees: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          kind: Database["public"]["Enums"]["appointment_kind"]
          lead_id: string | null
          location: string | null
          notes: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          attendees?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["appointment_kind"]
          lead_id?: string | null
          location?: string | null
          notes?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          attendees?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["appointment_kind"]
          lead_id?: string | null
          location?: string | null
          notes?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          summary?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          summary?: string | null
        }
        Relationships: []
      }
      change_orders: {
        Row: {
          amount: number
          created_at: string
          description: string
          homeowner_approved: boolean
          id: string
          lead_id: string
          production_job_id: string | null
          status: string
          supplement_submitted: boolean
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          description: string
          homeowner_approved?: boolean
          id?: string
          lead_id: string
          production_job_id?: string | null
          status?: string
          supplement_submitted?: boolean
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          homeowner_approved?: boolean
          id?: string
          lead_id?: string
          production_job_id?: string | null
          status?: string
          supplement_submitted?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_production_job_id_fkey"
            columns: ["production_job_id"]
            isOneToOne: false
            referencedRelation: "production_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rules: {
        Row: {
          applies_to_role: Database["public"]["Enums"]["app_role"]
          basis: string
          created_at: string
          flat_amount: number | null
          id: string
          is_active: boolean
          name: string
          percent: number
        }
        ComputedFields: never
        Insert: {
          applies_to_role?: Database["public"]["Enums"]["app_role"]
          basis?: string
          created_at?: string
          flat_amount?: number | null
          id?: string
          is_active?: boolean
          name: string
          percent?: number
        }
        Update: {
          applies_to_role?: Database["public"]["Enums"]["app_role"]
          basis?: string
          created_at?: string
          flat_amount?: number | null
          id?: string
          is_active?: boolean
          name?: string
          percent?: number
        }
        Relationships: []
      }
      commission_tiers: {
        Row: {
          id: number
          label: string
          max_closed: number | null
          min_closed: number
          rate: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          label: string
          max_closed?: number | null
          min_closed: number
          rate: number
        }
        Update: {
          id?: number
          label?: string
          max_closed?: number | null
          min_closed?: number
          rate?: number
        }
        Relationships: []
      }
      commissions: {
        Row: {
          amount: number
          created_at: string
          id: string
          lead_id: string
          paid_at: string | null
          rep_id: string | null
          rule_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          lead_id: string
          paid_at?: string | null
          rep_id?: string | null
          rule_id?: string | null
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          lead_id?: string
          paid_at?: string | null
          rep_id?: string | null
          rule_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "commission_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          customer_id: string | null
          email: string | null
          id: string
          is_primary: boolean
          name: string
          phone: string | null
          relationship: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean
          name: string
          phone?: string | null
          relationship?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean
          name?: string
          phone?: string | null
          relationship?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          contract_amount: number | null
          contract_type: string
          created_at: string
          customer_id: string | null
          direction_to_pay_signed: boolean
          id: string
          lead_id: string
          notes: string | null
          rescission_ends_at: string | null
          signed_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_amount?: number | null
          contract_type?: string
          created_at?: string
          customer_id?: string | null
          direction_to_pay_signed?: boolean
          id?: string
          lead_id: string
          notes?: string | null
          rescission_ends_at?: string | null
          signed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          contract_amount?: number | null
          contract_type?: string
          created_at?: string
          customer_id?: string | null
          direction_to_pay_signed?: boolean
          id?: string
          lead_id?: string
          notes?: string | null
          rescission_ends_at?: string | null
          signed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address_line1: string | null
          city: string | null
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          notes: string | null
          phone: string | null
          postal_code: string | null
          preferred_contact: string | null
          property_id: string | null
          secondary_phone: string | null
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_contact?: string | null
          property_id?: string | null
          secondary_phone?: string | null
          state?: string | null
          updated_at?: string
        }
        Update: {
          address_line1?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_contact?: string | null
          property_id?: string | null
          secondary_phone?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          caption: string | null
          category: Database["public"]["Enums"]["document_category"]
          created_at: string
          customer_id: string | null
          file_name: string
          file_size: number | null
          id: string
          inspection_report_id: string | null
          lead_id: string | null
          mime_type: string | null
          storage_path: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          customer_id?: string | null
          file_name: string
          file_size?: number | null
          id?: string
          inspection_report_id?: string | null
          lead_id?: string | null
          mime_type?: string | null
          storage_path: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          customer_id?: string | null
          file_name?: string
          file_size?: number | null
          id?: string
          inspection_report_id?: string | null
          lead_id?: string | null
          mime_type?: string | null
          storage_path?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_inspection_report_id_fkey"
            columns: ["inspection_report_id"]
            isOneToOne: false
            referencedRelation: "inspection_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      email_log: {
        Row: {
          created_at: string
          error: string | null
          id: string
          kind: string
          lead_id: string | null
          provider_id: string | null
          recipient: string
          sent_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          lead_id?: string | null
          provider_id?: string | null
          recipient: string
          sent_by?: string | null
          status: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          provider_id?: string | null
          recipient?: string
          sent_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_line_items: {
        Row: {
          created_at: string
          estimate_id: string
          id: string
          item: string
          quantity: number
          sort_order: number
          source: string
          total: number | null
          unit: string | null
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimate_id: string
          id?: string
          item: string
          quantity?: number
          sort_order?: number
          source?: string
          total?: never
          unit?: string | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          estimate_id?: string
          id?: string
          item?: string
          quantity?: number
          sort_order?: number
          source?: string
          total?: never
          unit?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_line_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          created_at: string
          created_by: string | null
          estimate_number: string | null
          id: string
          labor_squares: number | null
          labor_type: string | null
          lead_id: string
          notes: string | null
          scope_gap_amount: number | null
          source: string
          status: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estimate_number?: string | null
          id?: string
          labor_squares?: number | null
          labor_type?: string | null
          lead_id: string
          notes?: string | null
          scope_gap_amount?: number | null
          source?: string
          status?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimate_number?: string | null
          id?: string
          labor_squares?: number | null
          labor_type?: string | null
          lead_id?: string
          notes?: string | null
          scope_gap_amount?: number | null
          source?: string
          status?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          holiday_date: string
          name: string
        }
        ComputedFields: never
        Insert: {
          holiday_date: string
          name: string
        }
        Update: {
          holiday_date?: string
          name?: string
        }
        Relationships: []
      }
      inspection_reports: {
        Row: {
          created_at: string
          created_by: string | null
          damage_areas: string[] | null
          damage_type: string | null
          id: string
          inspection_notes: string | null
          lead_id: string
          roof_age: number | null
          roof_condition: string | null
          roof_stories: number | null
          roof_type: string | null
          storm_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          damage_areas?: string[] | null
          damage_type?: string | null
          id?: string
          inspection_notes?: string | null
          lead_id: string
          roof_age?: number | null
          roof_condition?: string | null
          roof_stories?: number | null
          roof_type?: string | null
          storm_date?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          damage_areas?: string[] | null
          damage_type?: string | null
          id?: string
          inspection_notes?: string | null
          lead_id?: string
          roof_age?: number | null
          roof_condition?: string | null
          roof_stories?: number | null
          roof_type?: string | null
          storm_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_reports_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_reports_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_claims: {
        Row: {
          acv_amount: number | null
          adjuster_email: string | null
          adjuster_meeting_at: string | null
          adjuster_name: string | null
          adjuster_phone: string | null
          adjuster_report_received_at: string | null
          carrier: string | null
          claim_number: string | null
          created_at: string
          date_filed: string | null
          date_of_loss: string | null
          deductible: number | null
          depreciation_amount: number | null
          depreciation_non_recoverable: number | null
          depreciation_recoverable: number | null
          depreciation_released_at: string | null
          id: string
          lead_id: string
          notes: string | null
          policy_details: string | null
          policy_number: string | null
          policy_summary: Json | null
          rcv_amount: number | null
          reinspection_at: string | null
          scope_document_id: string | null
          scope_summary: Json | null
          type_of_loss: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acv_amount?: number | null
          adjuster_email?: string | null
          adjuster_meeting_at?: string | null
          adjuster_name?: string | null
          adjuster_phone?: string | null
          adjuster_report_received_at?: string | null
          carrier?: string | null
          claim_number?: string | null
          created_at?: string
          date_filed?: string | null
          date_of_loss?: string | null
          deductible?: number | null
          depreciation_amount?: number | null
          depreciation_non_recoverable?: number | null
          depreciation_recoverable?: number | null
          depreciation_released_at?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          policy_details?: string | null
          policy_number?: string | null
          policy_summary?: Json | null
          rcv_amount?: number | null
          reinspection_at?: string | null
          scope_document_id?: string | null
          scope_summary?: Json | null
          type_of_loss?: string | null
          updated_at?: string
        }
        Update: {
          acv_amount?: number | null
          adjuster_email?: string | null
          adjuster_meeting_at?: string | null
          adjuster_name?: string | null
          adjuster_phone?: string | null
          adjuster_report_received_at?: string | null
          carrier?: string | null
          claim_number?: string | null
          created_at?: string
          date_filed?: string | null
          date_of_loss?: string | null
          deductible?: number | null
          depreciation_amount?: number | null
          depreciation_non_recoverable?: number | null
          depreciation_recoverable?: number | null
          depreciation_released_at?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          policy_details?: string | null
          policy_number?: string | null
          policy_summary?: Json | null
          rcv_amount?: number | null
          reinspection_at?: string | null
          scope_document_id?: string | null
          scope_summary?: Json | null
          type_of_loss?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "insurance_claims_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_claims_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_claims_scope_document_id_fkey"
            columns: ["scope_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          balance: number | null
          computed: Json | null
          created_at: string
          deductible_amount: number
          due_at: string | null
          id: string
          invoice_number: string | null
          invoice_type: string
          is_primary: boolean
          issued_at: string | null
          lead_id: string
          notes: string | null
          paid_at: string | null
          status: string
          storage_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          balance?: number | null
          computed?: Json | null
          created_at?: string
          deductible_amount?: number
          due_at?: string | null
          id?: string
          invoice_number?: string | null
          invoice_type?: string
          is_primary?: boolean
          issued_at?: string | null
          lead_id: string
          notes?: string | null
          paid_at?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          balance?: number | null
          computed?: Json | null
          created_at?: string
          deductible_amount?: number
          due_at?: string | null
          id?: string
          invoice_number?: string | null
          invoice_type?: string
          is_primary?: boolean
          issued_at?: string | null
          lead_id?: string
          notes?: string | null
          paid_at?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_stage_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_task_code: string | null
          id: string
          is_override: boolean
          lead_id: string
          reason: string | null
          to_task_code: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_task_code?: string | null
          id?: string
          is_override?: boolean
          lead_id: string
          reason?: string | null
          to_task_code: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_task_code?: string | null
          id?: string
          is_override?: boolean
          lead_id?: string
          reason?: string | null
          to_task_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_rep_id: string | null
          closed_at: string | null
          contract_amount: number | null
          contract_signed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          estimated_value: number
          id: string
          inspection_date: string | null
          install_date: string | null
          lead_number: string
          net_amount: number | null
          next_follow_up_at: string | null
          notes: string | null
          overhead_amount: number | null
          production_manager_id: string | null
          property_id: string | null
          rescission_ends_at: string | null
          service_agreement_signed_at: string | null
          source: Database["public"]["Enums"]["lead_source"]
          source_detail: string | null
          stage_id: number
          status: Database["public"]["Enums"]["lead_status"]
          storm_date: string | null
          task_code: string
          test_seed_tag: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_rep_id?: string | null
          closed_at?: string | null
          contract_amount?: number | null
          contract_signed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          estimated_value?: number
          id?: string
          inspection_date?: string | null
          install_date?: string | null
          lead_number?: string
          net_amount?: number | null
          next_follow_up_at?: string | null
          notes?: string | null
          overhead_amount?: number | null
          production_manager_id?: string | null
          property_id?: string | null
          rescission_ends_at?: string | null
          service_agreement_signed_at?: string | null
          source?: Database["public"]["Enums"]["lead_source"]
          source_detail?: string | null
          stage_id?: number
          status?: Database["public"]["Enums"]["lead_status"]
          storm_date?: string | null
          task_code?: string
          test_seed_tag?: string | null
          updated_at?: string
        }
        Update: {
          assigned_rep_id?: string | null
          closed_at?: string | null
          contract_amount?: number | null
          contract_signed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          estimated_value?: number
          id?: string
          inspection_date?: string | null
          install_date?: string | null
          lead_number?: string
          net_amount?: number | null
          next_follow_up_at?: string | null
          notes?: string | null
          overhead_amount?: number | null
          production_manager_id?: string | null
          property_id?: string | null
          rescission_ends_at?: string | null
          service_agreement_signed_at?: string | null
          source?: Database["public"]["Enums"]["lead_source"]
          source_detail?: string | null
          stage_id?: number
          status?: Database["public"]["Enums"]["lead_status"]
          storm_date?: string | null
          task_code?: string
          test_seed_tag?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_task_code_fkey"
            columns: ["task_code"]
            isOneToOne: false
            referencedRelation: "pipeline_tasks"
            referencedColumns: ["code"]
          },
        ]
      }
      material_prices: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          unit: string | null
          unit_price: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          unit?: string | null
          unit_price?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          unit?: string | null
          unit_price?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      milestone_payouts: {
        Row: {
          amount: number
          created_at: string
          eligible_at: string | null
          id: string
          kind: string
          lead_id: string
          milestone: number
          net_snapshot: number | null
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_reference: string | null
          rep_id: string | null
          status: string
          tier_rate: number | null
          triggered_at: string
          triggered_by_task: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          eligible_at?: string | null
          id?: string
          kind?: string
          lead_id: string
          milestone: number
          net_snapshot?: number | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_reference?: string | null
          rep_id?: string | null
          status?: string
          tier_rate?: number | null
          triggered_at?: string
          triggered_by_task?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          eligible_at?: string | null
          id?: string
          kind?: string
          lead_id?: string
          milestone?: number
          net_snapshot?: number | null
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_reference?: string | null
          rep_id?: string | null
          status?: string
          tier_rate?: number | null
          triggered_at?: string
          triggered_by_task?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_payouts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_payouts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          lead_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          lead_id?: string | null
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          lead_id: string | null
          message: string
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          lead_id?: string | null
          message: string
          task_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          lead_id?: string | null
          message?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string | null
          kind: Database["public"]["Enums"]["payment_kind"]
          lead_id: string
          method: string | null
          notes: string | null
          received_at: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          kind?: Database["public"]["Enums"]["payment_kind"]
          lead_id: string
          method?: string | null
          notes?: string | null
          received_at?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          kind?: Database["public"]["Enums"]["payment_kind"]
          lead_id?: string
          method?: string | null
          notes?: string | null
          received_at?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          id: number
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id: number
          name: string
          sort_order: number
        }
        Update: {
          id?: number
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      pipeline_tasks: {
        Row: {
          appointment: Json | null
          closes_deal: boolean
          code: string
          description: string
          display_code: string | null
          display_stage_id: number | null
          ensure_kinds: string[]
          followups: NonNullable<Json>
          hidden: boolean
          is_terminal: boolean
          name: string
          next_codes: string[]
          required_fields: string[]
          set_status: Database["public"]["Enums"]["lead_status"] | null
          sort_order: number
          stage_id: number
          starts_rescission: boolean
          terminal: boolean
        }
        ComputedFields: never
        Insert: {
          appointment?: Json | null
          closes_deal?: boolean
          code: string
          description: string
          display_code?: string | null
          display_stage_id?: number | null
          ensure_kinds?: string[]
          followups?: NonNullable<Json>
          hidden?: boolean
          is_terminal?: boolean
          name: string
          next_codes?: string[]
          required_fields?: string[]
          set_status?: Database["public"]["Enums"]["lead_status"] | null
          sort_order: number
          stage_id: number
          starts_rescission?: boolean
          terminal?: boolean
        }
        Update: {
          appointment?: Json | null
          closes_deal?: boolean
          code?: string
          description?: string
          display_code?: string | null
          display_stage_id?: number | null
          ensure_kinds?: string[]
          followups?: NonNullable<Json>
          hidden?: boolean
          is_terminal?: boolean
          name?: string
          next_codes?: string[]
          required_fields?: string[]
          set_status?: Database["public"]["Enums"]["lead_status"] | null
          sort_order?: number
          stage_id?: number
          starts_rescission?: boolean
          terminal?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_tasks_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      production_jobs: {
        Row: {
          coc_emailed_at: string | null
          coc_issued_at: string | null
          coc_signed_at: string | null
          created_at: string
          crew_name: string | null
          id: string
          install_date: string | null
          lead_id: string
          material_delivery_date: string | null
          material_order_status: string
          material_ordered_at: string | null
          notes: string | null
          permit_approved_at: string | null
          permit_status: string
          permit_submitted_at: string | null
          production_manager_id: string | null
          punch_list: string | null
          qc_passed_at: string | null
          rescheduled_to: string | null
          updated_at: string
          walkthrough_at: string | null
          warranty_registered_at: string | null
          weather_delay_notes: string | null
        }
        ComputedFields: never
        Insert: {
          coc_emailed_at?: string | null
          coc_issued_at?: string | null
          coc_signed_at?: string | null
          created_at?: string
          crew_name?: string | null
          id?: string
          install_date?: string | null
          lead_id: string
          material_delivery_date?: string | null
          material_order_status?: string
          material_ordered_at?: string | null
          notes?: string | null
          permit_approved_at?: string | null
          permit_status?: string
          permit_submitted_at?: string | null
          production_manager_id?: string | null
          punch_list?: string | null
          qc_passed_at?: string | null
          rescheduled_to?: string | null
          updated_at?: string
          walkthrough_at?: string | null
          warranty_registered_at?: string | null
          weather_delay_notes?: string | null
        }
        Update: {
          coc_emailed_at?: string | null
          coc_issued_at?: string | null
          coc_signed_at?: string | null
          created_at?: string
          crew_name?: string | null
          id?: string
          install_date?: string | null
          lead_id?: string
          material_delivery_date?: string | null
          material_order_status?: string
          material_ordered_at?: string | null
          notes?: string | null
          permit_approved_at?: string | null
          permit_status?: string
          permit_submitted_at?: string | null
          production_manager_id?: string | null
          punch_list?: string | null
          qc_passed_at?: string | null
          rescheduled_to?: string | null
          updated_at?: string
          walkthrough_at?: string | null
          warranty_registered_at?: string | null
          weather_delay_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "production_jobs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_jobs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          job_title: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          address_line1: string
          address_line2: string | null
          city: string
          created_at: string
          id: string
          jurisdiction: string | null
          notes: string | null
          postal_code: string
          property_type: Database["public"]["Enums"]["property_type"]
          roof_age: number | null
          roof_stories: number | null
          roof_type: Database["public"]["Enums"]["roof_type"]
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line1: string
          address_line2?: string | null
          city?: string
          created_at?: string
          id?: string
          jurisdiction?: string | null
          notes?: string | null
          postal_code?: string
          property_type?: Database["public"]["Enums"]["property_type"]
          roof_age?: number | null
          roof_stories?: number | null
          roof_type?: Database["public"]["Enums"]["roof_type"]
          state?: string
          updated_at?: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          city?: string
          created_at?: string
          id?: string
          jurisdiction?: string | null
          notes?: string | null
          postal_code?: string
          property_type?: Database["public"]["Enums"]["property_type"]
          roof_age?: number | null
          roof_stories?: number | null
          roof_type?: Database["public"]["Enums"]["roof_type"]
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      supplement_applications: {
        Row: {
          amount: number
          applied_at: string
          applied_by: string | null
          change_order_id: string | null
          id: string
          lead_id: string
          supplement_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          applied_at?: string
          applied_by?: string | null
          change_order_id?: string | null
          id?: string
          lead_id: string
          supplement_id: string
        }
        Update: {
          amount?: number
          applied_at?: string
          applied_by?: string | null
          change_order_id?: string | null
          id?: string
          lead_id?: string
          supplement_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplement_applications_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplement_applications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplement_applications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplement_applications_supplement_id_fkey"
            columns: ["supplement_id"]
            isOneToOne: true
            referencedRelation: "supplements"
            referencedColumns: ["id"]
          },
        ]
      }
      supplements: {
        Row: {
          adjuster_email: string | null
          adjuster_name: string | null
          adjuster_phone: string | null
          appeal_outcome: string | null
          appeal_submitted_at: string | null
          approved_amount: number | null
          carrier_response_at: string | null
          code_upgrade_items: string | null
          created_at: string
          created_by: string | null
          denial_reason: string | null
          id: string
          lead_id: string
          line_items: string | null
          notes: string | null
          requested_amount: number | null
          scope_description: string | null
          status: string
          submitted_at: string | null
          supplement_number: number
          supporting_docs_notes: string | null
          updated_at: string
          xactimate_line_codes: string | null
        }
        ComputedFields: never
        Insert: {
          adjuster_email?: string | null
          adjuster_name?: string | null
          adjuster_phone?: string | null
          appeal_outcome?: string | null
          appeal_submitted_at?: string | null
          approved_amount?: number | null
          carrier_response_at?: string | null
          code_upgrade_items?: string | null
          created_at?: string
          created_by?: string | null
          denial_reason?: string | null
          id?: string
          lead_id: string
          line_items?: string | null
          notes?: string | null
          requested_amount?: number | null
          scope_description?: string | null
          status?: string
          submitted_at?: string | null
          supplement_number?: number
          supporting_docs_notes?: string | null
          updated_at?: string
          xactimate_line_codes?: string | null
        }
        Update: {
          adjuster_email?: string | null
          adjuster_name?: string | null
          adjuster_phone?: string | null
          appeal_outcome?: string | null
          appeal_submitted_at?: string | null
          approved_amount?: number | null
          carrier_response_at?: string | null
          code_upgrade_items?: string | null
          created_at?: string
          created_by?: string | null
          denial_reason?: string | null
          id?: string
          lead_id?: string
          line_items?: string | null
          notes?: string | null
          requested_amount?: number | null
          scope_description?: string | null
          status?: string
          submitted_at?: string | null
          supplement_number?: number
          supporting_docs_notes?: string | null
          updated_at?: string
          xactimate_line_codes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplements_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplements_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          auto_generated: boolean
          completed_at: string | null
          created_at: string
          created_by: string | null
          details: string | null
          due_at: string | null
          id: string
          kind: string
          lead_id: string | null
          priority: string
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
          workflow_task_code: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          auto_generated?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          details?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          priority?: string
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
          workflow_task_code?: string | null
        }
        Update: {
          assigned_to?: string | null
          auto_generated?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          details?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          priority?: string
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
          workflow_task_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          created_at: string
          granted_by: string | null
          permission: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          permission: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          permission?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      leads_public: {
        Row: {
          assigned_rep_id: string | null
          closed_at: string | null
          contract_amount: number | null
          contract_signed_at: string | null
          created_at: string | null
          customer_id: string | null
          id: string | null
          inspection_date: string | null
          install_date: string | null
          lead_number: string | null
          net_amount: number | null
          next_follow_up_at: string | null
          overhead_amount: number | null
          production_manager_id: string | null
          property_id: string | null
          rescission_ends_at: string | null
          source: Database["public"]["Enums"]["lead_source"] | null
          stage_id: number | null
          status: Database["public"]["Enums"]["lead_status"] | null
          task_code: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_rep_id?: string | null
          closed_at?: string | null
          contract_amount?: never
          contract_signed_at?: string | null
          created_at?: string | null
          customer_id?: string | null
          id?: string | null
          inspection_date?: string | null
          install_date?: string | null
          lead_number?: string | null
          net_amount?: never
          next_follow_up_at?: string | null
          overhead_amount?: never
          production_manager_id?: string | null
          property_id?: string | null
          rescission_ends_at?: string | null
          source?: Database["public"]["Enums"]["lead_source"] | null
          stage_id?: number | null
          status?: Database["public"]["Enums"]["lead_status"] | null
          task_code?: string | null
          updated_at?: string | null
        }
        Update: {
          assigned_rep_id?: string | null
          closed_at?: string | null
          contract_amount?: never
          contract_signed_at?: string | null
          created_at?: string | null
          customer_id?: string | null
          id?: string | null
          inspection_date?: string | null
          install_date?: string | null
          lead_number?: string | null
          net_amount?: never
          next_follow_up_at?: string | null
          overhead_amount?: never
          production_manager_id?: string | null
          property_id?: string | null
          rescission_ends_at?: string | null
          source?: Database["public"]["Enums"]["lead_source"] | null
          stage_id?: number | null
          status?: Database["public"]["Enums"]["lead_status"] | null
          task_code?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_task_code_fkey"
            columns: ["task_code"]
            isOneToOne: false
            referencedRelation: "pipeline_tasks"
            referencedColumns: ["code"]
          },
        ]
      }
    }
    Functions: {
      advance_lead: {
        Args: {
          p_lead_id: string
          p_override?: boolean
          p_reason?: string
          p_to_code: string
        }
        Returns: {
          assigned_rep_id: string | null
          closed_at: string | null
          contract_amount: number | null
          contract_signed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          estimated_value: number
          id: string
          inspection_date: string | null
          install_date: string | null
          lead_number: string
          net_amount: number | null
          next_follow_up_at: string | null
          notes: string | null
          overhead_amount: number | null
          production_manager_id: string | null
          property_id: string | null
          rescission_ends_at: string | null
          service_agreement_signed_at: string | null
          source: Database["public"]["Enums"]["lead_source"]
          source_detail: string | null
          stage_id: number
          status: Database["public"]["Enums"]["lead_status"]
          storm_date: string | null
          task_code: string
          test_seed_tag: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "leads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      calc_lead_gross_after_costs: {
        Args: { _contract_amount: number; _lead_id: string }
        Returns: number
      }
      calc_lead_net_amount: {
        Args: { _contract_amount: number; _lead_id: string }
        Returns: number
      }
      calc_lead_overhead_amount: {
        Args: { _contract_amount: number; _lead_id: string }
        Returns: number
      }
      calc_rescission_end:
        | {
            Args: { p_signed: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.calc_rescission_end(p_signed => date), public.calc_rescission_end(p_signed => timestamptz). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: { p_signed: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.calc_rescission_end(p_signed => date), public.calc_rescission_end(p_signed => timestamptz). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
      can_edit: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_estimate: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_see_lead: { Args: { _lead_id: string }; Returns: boolean }
      can_view_all_leads: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_view_finance: { Args: Record<PropertyKey, never>; Returns: boolean }
      cancel_lead: {
        Args: { p_lead_id: string; p_reason: string }
        Returns: {
          assigned_rep_id: string | null
          closed_at: string | null
          contract_amount: number | null
          contract_signed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          estimated_value: number
          id: string
          inspection_date: string | null
          install_date: string | null
          lead_number: string
          net_amount: number | null
          next_follow_up_at: string | null
          notes: string | null
          overhead_amount: number | null
          production_manager_id: string | null
          property_id: string | null
          rescission_ends_at: string | null
          service_agreement_signed_at: string | null
          source: Database["public"]["Enums"]["lead_source"]
          source_detail: string | null
          stage_id: number
          status: Database["public"]["Enums"]["lead_status"]
          storm_date: string | null
          task_code: string
          test_seed_tag: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "leads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clawback_lead_payouts: {
        Args: { p_lead_id: string; p_reason: string }
        Returns: undefined
      }
      compute_rcv_invoice: { Args: { p_lead_id: string }; Returns: Json }
      compute_rcv_invoice_internal: {
        Args: { p_lead_id: string }
        Returns: Json
      }
      create_lead: { Args: { payload: Json }; Returns: string }
      delete_crm_record: {
        Args: { p_id: string; p_summary?: string; p_table: string }
        Returns: string
      }
      generate_primary_invoice: {
        Args: {
          p_lead_id: string
          p_override_amount?: number
          p_reason?: string
        }
        Returns: {
          amount: number
          balance: number | null
          computed: Json | null
          created_at: string
          deductible_amount: number
          due_at: string | null
          id: string
          invoice_number: string | null
          invoice_type: string
          is_primary: boolean
          issued_at: string | null
          lead_id: string
          notes: string | null
          paid_at: string | null
          status: string
          storage_path: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_data_health: { Args: Record<PropertyKey, never>; Returns: Json }
      get_rep_commission: {
        Args: { rep_id: string }
        Returns: {
          commission_amount: number
          lifetime_closed: number
          milestone_1_payout: number
          milestone_2_payout: number
          milestone_3_payout: number
          next_tier_label: string
          next_tier_min: number
          tier_label: string
          tier_rate: number
          total_net: number
        }[]
      }
      get_rep_tier_rate: { Args: { _rep_id: string }; Returns: number }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_production_only: { Args: Record<PropertyKey, never>; Returns: boolean }
      log_activity: {
        Args: {
          p_body?: string
          p_lead_id: string
          p_subject: string
          p_type: Database["public"]["Enums"]["activity_type"]
        }
        Returns: string
      }
      log_audit: {
        Args: {
          p_action: string
          p_after?: Json
          p_before?: Json
          p_entity: string
          p_entity_id: string
          p_summary?: string
        }
        Returns: string
      }
      mark_payout_paid: {
        Args: { p_id: string; p_reference: string }
        Returns: {
          amount: number
          created_at: string
          eligible_at: string | null
          id: string
          kind: string
          lead_id: string
          milestone: number
          net_snapshot: number | null
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_reference: string | null
          rep_id: string | null
          status: string
          tier_rate: number | null
          triggered_at: string
          triggered_by_task: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "milestone_payouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owns_customer: { Args: { _customer_id: string }; Returns: boolean }
      owns_lead: { Args: { _lead_id: string }; Returns: boolean }
      owns_property: { Args: { _property_id: string }; Returns: boolean }
      purge_test_data: { Args: { p_confirm: string }; Returns: Json }
      purge_test_data_dry_run: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      recompute_invoice_balance: {
        Args: { p_invoice_id: string }
        Returns: undefined
      }
      refresh_lead_payouts: { Args: { p_lead_id: string }; Returns: undefined }
      run_intake_integrity_tests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      run_role_harness: { Args: Record<PropertyKey, never>; Returns: Json }
      run_workflow_integrity_tests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      storage_lead_id: { Args: { p_name: string }; Returns: string }
      task_rank: { Args: { p_code: string }; Returns: number }
      upsert_primary_invoice_internal: {
        Args: { p_amount: number; p_computed: Json; p_lead_id: string }
        Returns: {
          amount: number
          balance: number | null
          computed: Json | null
          created_at: string
          deductible_amount: number
          due_at: string | null
          id: string
          invoice_number: string | null
          invoice_type: string
          is_primary: boolean
          issued_at: string | null
          lead_id: string
          notes: string | null
          paid_at: string | null
          status: string
          storage_path: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      workflow_ensure_invoice: { Args: { p_lead_id: string }; Returns: string }
      workflow_missing_requirements: {
        Args: { p_lead_id: string; p_to_code: string }
        Returns: string[]
      }
    }
    Enums: {
      activity_type:
        | "call"
        | "email"
        | "sms"
        | "meeting"
        | "note"
        | "stage_change"
        | "document"
        | "appointment"
        | "task"
        | "system"
        | "coc_emailed"
      app_role:
        | "admin"
        | "owner_manager"
        | "sales_rep"
        | "production_manager"
        | "office_admin"
        | "viewer"
      appointment_kind:
        | "inspection"
        | "adjuster_meeting"
        | "production"
        | "walkthrough"
        | "follow_up"
        | "other"
      document_category:
        | "photo"
        | "adjuster_report"
        | "insurance_scope"
        | "xactimate_estimate"
        | "supplement"
        | "contract"
        | "direction_to_pay"
        | "permit"
        | "invoice"
        | "certificate_of_completion"
        | "warranty"
        | "other"
        | "coc"
        | "service_agreement"
      lead_source:
        | "door_to_door"
        | "website"
        | "phone"
        | "referral"
        | "insurance"
        | "facebook_google"
        | "other"
      lead_status: "open" | "won" | "lost" | "nurture"
      payment_kind:
        | "deductible"
        | "acv"
        | "depreciation"
        | "supplement"
        | "other"
      property_type:
        | "residential_single"
        | "residential_multi"
        | "condo"
        | "mobile"
        | "commercial_flat"
        | "commercial_low"
        | "commercial_steep"
        | "industrial"
        | "church"
        | "other"
      roof_type:
        | "asphalt_shingle"
        | "metal"
        | "tile"
        | "flat_tpo"
        | "flat_epdm"
        | "flat_mod"
        | "wood_shake"
        | "slate"
        | "other"
      task_status: "open" | "completed" | "cancelled"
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
      activity_type: [
        "call",
        "email",
        "sms",
        "meeting",
        "note",
        "stage_change",
        "document",
        "appointment",
        "task",
        "system",
        "coc_emailed",
      ],
      app_role: [
        "admin",
        "owner_manager",
        "sales_rep",
        "production_manager",
        "office_admin",
        "viewer",
      ],
      appointment_kind: [
        "inspection",
        "adjuster_meeting",
        "production",
        "walkthrough",
        "follow_up",
        "other",
      ],
      document_category: [
        "photo",
        "adjuster_report",
        "insurance_scope",
        "xactimate_estimate",
        "supplement",
        "contract",
        "direction_to_pay",
        "permit",
        "invoice",
        "certificate_of_completion",
        "warranty",
        "other",
        "coc",
        "service_agreement",
      ],
      lead_source: [
        "door_to_door",
        "website",
        "phone",
        "referral",
        "insurance",
        "facebook_google",
        "other",
      ],
      lead_status: ["open", "won", "lost", "nurture"],
      payment_kind: [
        "deductible",
        "acv",
        "depreciation",
        "supplement",
        "other",
      ],
      property_type: [
        "residential_single",
        "residential_multi",
        "condo",
        "mobile",
        "commercial_flat",
        "commercial_low",
        "commercial_steep",
        "industrial",
        "church",
        "other",
      ],
      roof_type: [
        "asphalt_shingle",
        "metal",
        "tile",
        "flat_tpo",
        "flat_epdm",
        "flat_mod",
        "wood_shake",
        "slate",
        "other",
      ],
      task_status: ["open", "completed", "cancelled"],
    },
  },
} as const
