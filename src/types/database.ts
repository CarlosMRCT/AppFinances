// Tipos do banco no formato do `supabase gen types typescript`.
// Fonte: supabase/migrations. Depois de aplicar a migration, pode regerar com:
//   npx supabase gen types typescript --project-id <id> --schema public > src/types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type HouseholdRow = {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      attachments: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          transaction_id: string | null;
          kind: Database['public']['Enums']['attachment_kind'];
          storage_path: string;
          mime_type: string | null;
          size_bytes: number | null;
          created_at: string;
          file_name: string | null;
          archived: boolean;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          transaction_id?: string | null;
          kind?: Database['public']['Enums']['attachment_kind'];
          storage_path: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
          file_name?: string | null;
          archived?: boolean;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          transaction_id?: string | null;
          kind?: Database['public']['Enums']['attachment_kind'];
          storage_path?: string;
          mime_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
          file_name?: string | null;
          archived?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'attachments_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
          {
            foreignKeyName: 'attachments_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
          {
            foreignKeyName: 'attachments_transaction_id_fkey',
            columns: ['transaction_id'],
            isOneToOne: false,
            referencedRelation: 'transactions',
            referencedColumns: ['id'],
          },
        ];
      };
      budgets: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string | null;
          category_id: string;
          month: string;
          expected_cents: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id?: string | null;
          category_id: string;
          month: string;
          expected_cents?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string | null;
          category_id?: string;
          month?: string;
          expected_cents?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budgets_category_id_household_id_fkey',
            columns: ['category_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'categories',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'budgets_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
          {
            foreignKeyName: 'budgets_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      card_installments: {
        Row: {
          id: string;
          purchase_id: string;
          number: number;
          bill_month: string;
          amount_cents: number;
        };
        Insert: {
          id?: string;
          purchase_id: string;
          number: number;
          bill_month: string;
          amount_cents: number;
        };
        Update: {
          id?: string;
          purchase_id?: string;
          number?: number;
          bill_month?: string;
          amount_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'card_installments_purchase_id_fkey',
            columns: ['purchase_id'],
            isOneToOne: false,
            referencedRelation: 'card_purchases',
            referencedColumns: ['id'],
          },
        ];
      };
      card_purchases: {
        Row: {
          id: string;
          household_id: string;
          card_id: string;
          description: string;
          installment_cents: number;
          installments: number;
          first_bill_month: string;
          category_id: string | null;
          responsible: Database['public']['Enums']['card_responsible'];
          third_party_id: string | null;
          purchase_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          card_id: string;
          description: string;
          installment_cents: number;
          installments?: number;
          first_bill_month: string;
          category_id?: string | null;
          responsible?: Database['public']['Enums']['card_responsible'];
          third_party_id?: string | null;
          purchase_date?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          card_id?: string;
          description?: string;
          installment_cents?: number;
          installments?: number;
          first_bill_month?: string;
          category_id?: string | null;
          responsible?: Database['public']['Enums']['card_responsible'];
          third_party_id?: string | null;
          purchase_date?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'card_purchases_card_id_household_id_fkey',
            columns: ['card_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'credit_cards',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'card_purchases_category_id_household_id_fkey',
            columns: ['category_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'categories',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'card_purchases_third_party_id_household_id_fkey',
            columns: ['third_party_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'third_parties',
            referencedColumns: ['id', 'household_id'],
          },
        ];
      };
      categories: {
        Row: {
          id: string;
          household_id: string;
          name: string;
          kind: Database['public']['Enums']['category_kind'];
          icon: string | null;
          is_active: boolean;
          sort_order: number;
          match_keywords: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          name: string;
          kind: Database['public']['Enums']['category_kind'];
          icon?: string | null;
          is_active?: boolean;
          sort_order?: number;
          match_keywords?: string[];
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          name?: string;
          kind?: Database['public']['Enums']['category_kind'];
          icon?: string | null;
          is_active?: boolean;
          sort_order?: number;
          match_keywords?: string[];
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
        ];
      };
      credit_cards: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          name: string;
          closing_day: number;
          due_day: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          name: string;
          closing_day: number;
          due_day: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          name?: string;
          closing_day?: number;
          due_day?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'credit_cards_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      debts: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          name: string;
          total_cents: number;
          installment_cents: number;
          installments: number;
          first_month: string;
          status: Database['public']['Enums']['debt_status'];
          paid_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          name: string;
          total_cents: number;
          installment_cents: number;
          installments: number;
          first_month: string;
          status?: Database['public']['Enums']['debt_status'];
          paid_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          name?: string;
          total_cents?: number;
          installment_cents?: number;
          installments?: number;
          first_month?: string;
          status?: Database['public']['Enums']['debt_status'];
          paid_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'debts_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      household_members: {
        Row: {
          household_id: string;
          user_id: string;
          role: Database['public']['Enums']['member_role'];
          joined_at: string;
        };
        Insert: {
          household_id: string;
          user_id: string;
          role?: Database['public']['Enums']['member_role'];
          joined_at?: string;
        };
        Update: {
          household_id?: string;
          user_id?: string;
          role?: Database['public']['Enums']['member_role'];
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
        ];
      };
      households: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          invite_code: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          invite_code?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      monthly_reconciliations: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          month: string;
          opening_balance_cents: number;
          bank_balance_cents: number | null;
          bank_balance_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          month: string;
          opening_balance_cents?: number;
          bank_balance_cents?: number | null;
          bank_balance_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          month?: string;
          opening_balance_cents?: number;
          bank_balance_cents?: number | null;
          bank_balance_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'monthly_reconciliations_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string;
          nickname: string | null;
          color: Database['public']['Enums']['profile_color'] | null;
          pix_key: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          nickname?: string | null;
          color?: Database['public']['Enums']['profile_color'] | null;
          pix_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          nickname?: string | null;
          color?: Database['public']['Enums']['profile_color'] | null;
          pix_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      recurring_items: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          description: string;
          amount_cents: number;
          category_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          day_of_month: number;
          scope: Database['public']['Enums']['expense_scope'];
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          description: string;
          amount_cents: number;
          category_id?: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          day_of_month: number;
          scope?: Database['public']['Enums']['expense_scope'];
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          description?: string;
          amount_cents?: number;
          category_id?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'];
          day_of_month?: number;
          scope?: Database['public']['Enums']['expense_scope'];
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_items_category_id_household_id_fkey',
            columns: ['category_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'categories',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'recurring_items_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      savings_boxes: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          name: string;
          institution: string | null;
          goal_cents: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          name: string;
          institution?: string | null;
          goal_cents?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          name?: string;
          institution?: string | null;
          goal_cents?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'savings_boxes_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      settlements: {
        Row: {
          id: string;
          household_id: string;
          month: string;
          from_user: string;
          to_user: string;
          amount_cents: number;
          settled_at: string;
          transaction_id: string | null;
        };
        Insert: {
          id?: string;
          household_id: string;
          month: string;
          from_user: string;
          to_user: string;
          amount_cents: number;
          settled_at?: string;
          transaction_id?: string | null;
        };
        Update: {
          id?: string;
          household_id?: string;
          month?: string;
          from_user?: string;
          to_user?: string;
          amount_cents?: number;
          settled_at?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'settlements_household_id_from_user_fkey',
            columns: ['household_id', 'from_user'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
          {
            foreignKeyName: 'settlements_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
          {
            foreignKeyName: 'settlements_household_id_to_user_fkey',
            columns: ['household_id', 'to_user'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
        ];
      };
      simulations: {
        Row: {
          id: string;
          household_id: string;
          name: string;
          params: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          name: string;
          params?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          name?: string;
          params?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'simulations_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
        ];
      };
      third_parties: {
        Row: {
          id: string;
          household_id: string;
          name: string;
          pix_key: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          name: string;
          pix_key?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          name?: string;
          pix_key?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'third_parties_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          household_id: string;
          owner_id: string;
          paid_by: string | null;
          kind: Database['public']['Enums']['transaction_kind'];
          description: string;
          amount_cents: number;
          date: string;
          competence_month: string;
          category_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          status: Database['public']['Enums']['transaction_status'];
          scope: Database['public']['Enums']['expense_scope'];
          owner_share_pct: number | null;
          third_party_id: string | null;
          is_refund: boolean;
          recurring_id: string | null;
          card_installment_id: string | null;
          savings_box_id: string | null;
          reconciled: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          owner_id: string;
          paid_by?: string | null;
          kind: Database['public']['Enums']['transaction_kind'];
          description: string;
          amount_cents: number;
          date?: string;
          competence_month: string;
          category_id?: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          status?: Database['public']['Enums']['transaction_status'];
          scope?: Database['public']['Enums']['expense_scope'];
          owner_share_pct?: number | null;
          third_party_id?: string | null;
          is_refund?: boolean;
          recurring_id?: string | null;
          card_installment_id?: string | null;
          savings_box_id?: string | null;
          reconciled?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          household_id?: string;
          owner_id?: string;
          paid_by?: string | null;
          kind?: Database['public']['Enums']['transaction_kind'];
          description?: string;
          amount_cents?: number;
          date?: string;
          competence_month?: string;
          category_id?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'];
          status?: Database['public']['Enums']['transaction_status'];
          scope?: Database['public']['Enums']['expense_scope'];
          owner_share_pct?: number | null;
          third_party_id?: string | null;
          is_refund?: boolean;
          recurring_id?: string | null;
          card_installment_id?: string | null;
          savings_box_id?: string | null;
          reconciled?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_card_installment_id_fkey',
            columns: ['card_installment_id'],
            isOneToOne: false,
            referencedRelation: 'card_installments',
            referencedColumns: ['id'],
          },
          {
            foreignKeyName: 'transactions_category_id_household_id_fkey',
            columns: ['category_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'categories',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'transactions_household_id_fkey',
            columns: ['household_id'],
            isOneToOne: false,
            referencedRelation: 'households',
            referencedColumns: ['id'],
          },
          {
            foreignKeyName: 'transactions_household_id_owner_id_fkey',
            columns: ['household_id', 'owner_id'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
          {
            foreignKeyName: 'transactions_household_id_paid_by_fkey',
            columns: ['household_id', 'paid_by'],
            isOneToOne: false,
            referencedRelation: 'household_members',
            referencedColumns: ['household_id', 'user_id'],
          },
          {
            foreignKeyName: 'transactions_recurring_id_household_id_fkey',
            columns: ['recurring_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'recurring_items',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'transactions_savings_box_id_household_id_fkey',
            columns: ['savings_box_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'savings_boxes',
            referencedColumns: ['id', 'household_id'],
          },
          {
            foreignKeyName: 'transactions_third_party_id_household_id_fkey',
            columns: ['third_party_id', 'household_id'],
            isOneToOne: false,
            referencedRelation: 'third_parties',
            referencedColumns: ['id', 'household_id'],
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_months: { Args: { p_month: string; p_delta: number }; Returns: string };
      category_budget: {
        Args: { p_month: string; p_person?: string | null };
        Returns: {
          category_id: string | null;
          category_name: string;
          expected_cents: number;
          spent_cents: number;
          spent_bp: number | null;
        }[];
      };
      copy_budgets_from_previous_month: { Args: { p_month: string; p_owner?: string | null }; Returns: number };
      description_suggestions: {
        Args: { p_query: string; p_limit?: number };
        Returns: {
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          category_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          last_date: string;
        }[];
      };
      home_summary: { Args: { p_month: string; p_person?: string | null }; Returns: Json };
      month_movements: {
        Args: {
          p_month: string;
          p_person?: string | null;
          p_status?: Database['public']['Enums']['transaction_status'] | null;
        };
        Returns: {
          id: string;
          date: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          amount_cents: number;
          share_cents: number;
          signed_cents: number;
          day_total_cents: number;
          owner_id: string;
          paid_by: string | null;
          scope: Database['public']['Enums']['expense_scope'];
          owner_share_pct: number | null;
          category_id: string | null;
          category_name: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          is_refund: boolean;
        }[];
      };
      my_household_id: { Args: never; Returns: string };
      generate_recurring_for_month: { Args: { p_month: string }; Returns: number };
      card_overview: { Args: { p_card_id: string; p_month: string }; Returns: Json };
      create_card_purchase: {
        Args: {
          p_card_id: string;
          p_description: string;
          p_installment_cents: number;
          p_installments: number;
          p_responsible: Database['public']['Enums']['card_responsible'];
          p_category_id?: string | null;
          p_purchase_date?: string | null;
          p_third_party_id?: string | null;
        };
        Returns: string;
      };
      set_card_purchase_responsible: {
        Args: {
          p_purchase_id: string;
          p_responsible: Database['public']['Enums']['card_responsible'];
          p_third_party_id?: string | null;
        };
        Returns: undefined;
      };
      delete_card_purchase: { Args: { p_purchase_id: string }; Returns: undefined };
      register_third_party_payment: {
        Args: { p_card_id: string; p_bill_month: string; p_third_party_id: string };
        Returns: number;
      };
      couple_settlement: { Args: { p_month: string }; Returns: Json };
      settle_couple_month: { Args: { p_month: string }; Returns: Json };
      set_budget: {
        Args: { p_month: string; p_owner: string | null; p_category_id: string; p_expected_cents: number };
        Returns: undefined;
      };
      create_household: { Args: { name: string }; Returns: HouseholdRow };
      is_household_member: { Args: { p_household_id: string }; Returns: boolean };
      join_household: { Args: { invite_code: string }; Returns: HouseholdRow };
      shares_household_with: { Args: { p_user_id: string }; Returns: boolean };
      today_sao_paulo: { Args: never; Returns: string };
      savings_overview: { Args: never; Returns: Json };
      savings_box_history: {
        Args: { p_box_id: string };
        Returns: {
          id: string;
          date: string;
          competence_month: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          description: string;
          amount_cents: number;
          signed_cents: number;
        }[];
      };
      savings_deposit: {
        Args: { p_box_id: string; p_amount_cents: number; p_date?: string | null; p_competence_month?: string | null };
        Returns: string;
      };
      savings_withdraw: {
        Args: { p_box_id: string; p_amount_cents: number; p_date?: string | null; p_competence_month?: string | null };
        Returns: string;
      };
      delete_savings_box: { Args: { p_box_id: string }; Returns: undefined };
      reconciliation: { Args: { p_month: string }; Returns: Json };
      save_reconciliation: {
        Args: {
          p_month: string;
          p_opening_cents: number;
          p_bank_balance_cents?: number | null;
          p_bank_balance_at?: string | null;
        };
        Returns: undefined;
      };
      set_transaction_reconciled: { Args: { p_transaction_id: string; p_reconciled: boolean }; Returns: undefined };
      storage_household_id: { Args: { p_name: string }; Returns: string | null };
      import_category_history: {
        Args: never;
        Returns: {
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          category_id: string | null;
          uses: number;
        }[];
      };
      import_card_bill: { Args: { p_card_id: string; p_bill_month: string; p_items: Json }; Returns: number };
      month_diff: { Args: { p_from: string; p_to: string }; Returns: number };
      debts_overview: { Args: { p_person?: string | null }; Returns: Json };
      living_together_baseline: { Args: { p_groups: Json }; Returns: Json };
    };
    Enums: {
      attachment_kind: 'receipt' | 'invoice' | 'payslip' | 'bank_statement' | 'card_bill' | 'other';
      card_responsible: 'owner' | 'shared' | 'third_party';
      category_kind: 'income' | 'expense';
      debt_status: 'active' | 'paid';
      expense_scope: 'personal' | 'shared';
      member_role: 'owner' | 'member';
      payment_method: 'debit' | 'credit' | 'pix' | 'cash' | 'savings';
      profile_color: 'terracotta' | 'forest';
      transaction_kind: 'income' | 'expense' | 'savings_in' | 'savings_out' | 'settlement';
      transaction_status: 'done' | 'planned';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database['public'];

export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];

export const Constants = {
  public: {
    Enums: {
      attachment_kind: ['receipt', 'invoice', 'payslip', 'bank_statement', 'card_bill', 'other'],
      card_responsible: ['owner', 'shared', 'third_party'],
      category_kind: ['income', 'expense'],
      debt_status: ['active', 'paid'],
      expense_scope: ['personal', 'shared'],
      member_role: ['owner', 'member'],
      payment_method: ['debit', 'credit', 'pix', 'cash', 'savings'],
      profile_color: ['terracotta', 'forest'],
      transaction_kind: ['income', 'expense', 'savings_in', 'savings_out', 'settlement'],
      transaction_status: ['done', 'planned'],
    },
  },
} as const;
