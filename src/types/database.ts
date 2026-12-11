// Gerado a partir do banco com `npm run db:types` (supabase gen types typescript).
// Não edite à mão: depois de cada migration aplicada, gere de novo.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      attachments: {
        Row: {
          archived: boolean;
          created_at: string;
          file_name: string | null;
          household_id: string;
          id: string;
          kind: Database['public']['Enums']['attachment_kind'];
          mime_type: string | null;
          owner_id: string;
          size_bytes: number | null;
          storage_path: string;
          transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived?: boolean;
          created_at?: string;
          file_name?: string | null;
          household_id?: string;
          id?: string;
          kind?: Database['public']['Enums']['attachment_kind'];
          mime_type?: string | null;
          owner_id?: string;
          size_bytes?: number | null;
          storage_path: string;
          transaction_id?: string | null;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          file_name?: string | null;
          household_id?: string;
          id?: string;
          kind?: Database['public']['Enums']['attachment_kind'];
          mime_type?: string | null;
          owner_id?: string;
          size_bytes?: number | null;
          storage_path?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'attachments_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attachments_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
          {
            foreignKeyName: 'attachments_household_id_transaction_id_fkey';
            columns: ['household_id', 'transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['household_id', 'id'];
          },
        ];
      };
      budgets: {
        Row: {
          category_id: string;
          created_at: string;
          expected_cents: number;
          household_id: string;
          id: string;
          month: string;
          owner_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          expected_cents: number;
          household_id?: string;
          id?: string;
          month: string;
          owner_id?: string | null;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          expected_cents?: number;
          household_id?: string;
          id?: string;
          month?: string;
          owner_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budgets_household_id_category_id_fkey';
            columns: ['household_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'budgets_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budgets_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      card_installments: {
        Row: {
          amount_cents: number;
          bill_month: string;
          created_at: string;
          household_id: string;
          id: string;
          number: number;
          purchase_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          bill_month: string;
          created_at?: string;
          household_id?: string;
          id?: string;
          number: number;
          purchase_id: string;
        };
        Update: {
          amount_cents?: number;
          bill_month?: string;
          created_at?: string;
          household_id?: string;
          id?: string;
          number?: number;
          purchase_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'card_installments_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'card_installments_household_id_purchase_id_fkey';
            columns: ['household_id', 'purchase_id'];
            isOneToOne: false;
            referencedRelation: 'card_purchases';
            referencedColumns: ['household_id', 'id'];
          },
        ];
      };
      card_purchases: {
        Row: {
          card_id: string;
          category_id: string | null;
          created_at: string;
          description: string;
          first_bill_month: string;
          household_id: string;
          id: string;
          installment_cents: number;
          installments: number;
          purchase_date: string;
          responsible: Database['public']['Enums']['card_responsible'];
          third_party_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          category_id?: string | null;
          created_at?: string;
          description: string;
          first_bill_month: string;
          household_id?: string;
          id?: string;
          installment_cents: number;
          installments?: number;
          purchase_date?: string;
          responsible?: Database['public']['Enums']['card_responsible'];
          third_party_id?: string | null;
          updated_at?: string;
        };
        Update: {
          card_id?: string;
          category_id?: string | null;
          created_at?: string;
          description?: string;
          first_bill_month?: string;
          household_id?: string;
          id?: string;
          installment_cents?: number;
          installments?: number;
          purchase_date?: string;
          responsible?: Database['public']['Enums']['card_responsible'];
          third_party_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'card_purchases_household_id_card_id_fkey';
            columns: ['household_id', 'card_id'];
            isOneToOne: false;
            referencedRelation: 'credit_cards';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'card_purchases_household_id_category_id_fkey';
            columns: ['household_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'card_purchases_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'card_purchases_household_id_third_party_id_fkey';
            columns: ['household_id', 'third_party_id'];
            isOneToOne: false;
            referencedRelation: 'third_parties';
            referencedColumns: ['household_id', 'id'];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          household_id: string;
          icon: string | null;
          id: string;
          is_active: boolean;
          kind: Database['public']['Enums']['category_kind'];
          match_keywords: string[];
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          kind: Database['public']['Enums']['category_kind'];
          match_keywords?: string[];
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          kind?: Database['public']['Enums']['category_kind'];
          match_keywords?: string[];
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      credit_cards: {
        Row: {
          closing_day: number;
          created_at: string;
          due_day: number;
          household_id: string;
          id: string;
          name: string;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          closing_day: number;
          created_at?: string;
          due_day: number;
          household_id?: string;
          id?: string;
          name: string;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          closing_day?: number;
          created_at?: string;
          due_day?: number;
          household_id?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'credit_cards_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'credit_cards_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      debts: {
        Row: {
          created_at: string;
          first_month: string;
          household_id: string;
          id: string;
          installment_cents: number;
          installments: number;
          name: string;
          owner_id: string;
          paid_at: string | null;
          status: Database['public']['Enums']['debt_status'];
          total_cents: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_month: string;
          household_id?: string;
          id?: string;
          installment_cents: number;
          installments: number;
          name: string;
          owner_id?: string;
          paid_at?: string | null;
          status?: Database['public']['Enums']['debt_status'];
          total_cents: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_month?: string;
          household_id?: string;
          id?: string;
          installment_cents?: number;
          installments?: number;
          name?: string;
          owner_id?: string;
          paid_at?: string | null;
          status?: Database['public']['Enums']['debt_status'];
          total_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'debts_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'debts_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      household_members: {
        Row: {
          household_id: string;
          joined_at: string;
          role: Database['public']['Enums']['household_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          joined_at?: string;
          role?: Database['public']['Enums']['household_role'];
          user_id: string;
        };
        Update: {
          household_id?: string;
          joined_at?: string;
          role?: Database['public']['Enums']['household_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'household_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      households: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          invite_code: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invite_code: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invite_code?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      monthly_reconciliations: {
        Row: {
          bank_balance_at: string | null;
          bank_balance_cents: number | null;
          created_at: string;
          household_id: string;
          id: string;
          month: string;
          opening_balance_cents: number;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bank_balance_at?: string | null;
          bank_balance_cents?: number | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          month: string;
          opening_balance_cents?: number;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          bank_balance_at?: string | null;
          bank_balance_cents?: number | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          month?: string;
          opening_balance_cents?: number;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'monthly_reconciliations_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'monthly_reconciliations_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      profiles: {
        Row: {
          color: Database['public']['Enums']['profile_color'] | null;
          created_at: string;
          display_name: string;
          id: string;
          nickname: string | null;
          pix_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: Database['public']['Enums']['profile_color'] | null;
          created_at?: string;
          display_name: string;
          id: string;
          nickname?: string | null;
          pix_key?: string | null;
          updated_at?: string;
        };
        Update: {
          color?: Database['public']['Enums']['profile_color'] | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          nickname?: string | null;
          pix_key?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      recurring_generations: {
        Row: {
          generated_at: string;
          household_id: string;
          month: string;
          recurring_id: string;
        };
        ComputedFields: never;
        Insert: {
          generated_at?: string;
          household_id: string;
          month: string;
          recurring_id: string;
        };
        Update: {
          generated_at?: string;
          household_id?: string;
          month?: string;
          recurring_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_generations_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recurring_generations_household_id_recurring_id_fkey';
            columns: ['household_id', 'recurring_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_items';
            referencedColumns: ['household_id', 'id'];
          },
        ];
      };
      recurring_items: {
        Row: {
          amount_cents: number;
          category_id: string | null;
          created_at: string;
          day_of_month: number;
          description: string;
          household_id: string;
          id: string;
          is_active: boolean;
          owner_id: string;
          payment_method: Database['public']['Enums']['payment_method'];
          scope: Database['public']['Enums']['transaction_scope'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category_id?: string | null;
          created_at?: string;
          day_of_month: number;
          description: string;
          household_id?: string;
          id?: string;
          is_active?: boolean;
          owner_id?: string;
          payment_method: Database['public']['Enums']['payment_method'];
          scope?: Database['public']['Enums']['transaction_scope'];
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          category_id?: string | null;
          created_at?: string;
          day_of_month?: number;
          description?: string;
          household_id?: string;
          id?: string;
          is_active?: boolean;
          owner_id?: string;
          payment_method?: Database['public']['Enums']['payment_method'];
          scope?: Database['public']['Enums']['transaction_scope'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_items_household_id_category_id_fkey';
            columns: ['household_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'recurring_items_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recurring_items_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      savings_boxes: {
        Row: {
          created_at: string;
          goal_cents: number | null;
          household_id: string;
          id: string;
          institution: string | null;
          name: string;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          goal_cents?: number | null;
          household_id?: string;
          id?: string;
          institution?: string | null;
          name: string;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          goal_cents?: number | null;
          household_id?: string;
          id?: string;
          institution?: string | null;
          name?: string;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'savings_boxes_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'savings_boxes_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      settlements: {
        Row: {
          amount_cents: number;
          created_at: string;
          from_user: string;
          household_id: string;
          id: string;
          month: string;
          settled_at: string;
          to_user: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          from_user: string;
          household_id?: string;
          id?: string;
          month: string;
          settled_at?: string;
          to_user: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          from_user?: string;
          household_id?: string;
          id?: string;
          month?: string;
          settled_at?: string;
          to_user?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'settlements_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'settlements_household_id_from_user_fkey';
            columns: ['household_id', 'from_user'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
          {
            foreignKeyName: 'settlements_household_id_to_user_fkey';
            columns: ['household_id', 'to_user'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
        ];
      };
      simulations: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          params: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          id?: string;
          name: string;
          params?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          params?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'simulations_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      third_parties: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          pix_key: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id?: string;
          id?: string;
          name: string;
          pix_key?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          pix_key?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'third_parties_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      transactions: {
        Row: {
          amount_cents: number;
          bill_card_id: string | null;
          card_installment_id: string | null;
          category_id: string | null;
          competence_month: string;
          created_at: string;
          date: string;
          description: string;
          household_id: string;
          id: string;
          is_refund: boolean;
          kind: Database['public']['Enums']['transaction_kind'];
          notes: string | null;
          owner_id: string;
          owner_share_pct: number | null;
          paid_by: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          reconciled: boolean;
          recurring_id: string | null;
          savings_box_id: string | null;
          scope: Database['public']['Enums']['transaction_scope'];
          settlement_id: string | null;
          status: Database['public']['Enums']['transaction_status'];
          third_party_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          bill_card_id?: string | null;
          card_installment_id?: string | null;
          category_id?: string | null;
          competence_month: string;
          created_at?: string;
          date?: string;
          description: string;
          household_id?: string;
          id?: string;
          is_refund?: boolean;
          kind: Database['public']['Enums']['transaction_kind'];
          notes?: string | null;
          owner_id?: string;
          owner_share_pct?: number | null;
          paid_by?: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          reconciled?: boolean;
          recurring_id?: string | null;
          savings_box_id?: string | null;
          scope?: Database['public']['Enums']['transaction_scope'];
          settlement_id?: string | null;
          status?: Database['public']['Enums']['transaction_status'];
          third_party_id?: string | null;
          updated_at?: string;
        };
        Update: {
          amount_cents?: number;
          bill_card_id?: string | null;
          card_installment_id?: string | null;
          category_id?: string | null;
          competence_month?: string;
          created_at?: string;
          date?: string;
          description?: string;
          household_id?: string;
          id?: string;
          is_refund?: boolean;
          kind?: Database['public']['Enums']['transaction_kind'];
          notes?: string | null;
          owner_id?: string;
          owner_share_pct?: number | null;
          paid_by?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'];
          reconciled?: boolean;
          recurring_id?: string | null;
          savings_box_id?: string | null;
          scope?: Database['public']['Enums']['transaction_scope'];
          settlement_id?: string | null;
          status?: Database['public']['Enums']['transaction_status'];
          third_party_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_household_id_bill_card_id_fkey';
            columns: ['household_id', 'bill_card_id'];
            isOneToOne: false;
            referencedRelation: 'credit_cards';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'transactions_settlement_id_fkey';
            columns: ['settlement_id'];
            isOneToOne: true;
            referencedRelation: 'settlements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_household_id_card_installment_id_fkey';
            columns: ['household_id', 'card_installment_id'];
            isOneToOne: false;
            referencedRelation: 'card_installments';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'transactions_household_id_category_id_fkey';
            columns: ['household_id', 'category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'transactions_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_household_id_owner_id_fkey';
            columns: ['household_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
          {
            foreignKeyName: 'transactions_household_id_paid_by_fkey';
            columns: ['household_id', 'paid_by'];
            isOneToOne: false;
            referencedRelation: 'household_members';
            referencedColumns: ['household_id', 'user_id'];
          },
          {
            foreignKeyName: 'transactions_household_id_recurring_id_fkey';
            columns: ['household_id', 'recurring_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_items';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'transactions_household_id_savings_box_id_fkey';
            columns: ['household_id', 'savings_box_id'];
            isOneToOne: false;
            referencedRelation: 'savings_boxes';
            referencedColumns: ['household_id', 'id'];
          },
          {
            foreignKeyName: 'transactions_household_id_third_party_id_fkey';
            columns: ['household_id', 'third_party_id'];
            isOneToOne: false;
            referencedRelation: 'third_parties';
            referencedColumns: ['household_id', 'id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      import_category_history: {
        Args: Record<PropertyKey, never>;
        Returns: {
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          category_id: string;
          uses: number;
        }[];
      };
      import_existing: {
        Args: { p_from: string; p_to: string };
        Returns: {
          date: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          amount_cents: number;
        }[];
      };
      import_card_bill: {
        Args: { p_card: string; p_bill_month: string; p_items: Json };
        Returns: number;
      };
      debts_overview: { Args: { p_person?: string | null }; Returns: Json };
      month_diff: { Args: { p_from: string; p_to: string }; Returns: number };
      add_months: { Args: { p_delta: number; p_month: unknown }; Returns: unknown };
      create_household: {
        Args: { name: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          invite_code: string;
          name: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'households';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      current_household_id: { Args: Record<PropertyKey, never>; Returns: string };
      is_household_member: { Args: { p_household_id: string }; Returns: boolean };
      join_household: {
        Args: { invite_code: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          invite_code: string;
          name: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'households';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      seed_default_categories: { Args: { p_household_id: string }; Returns: undefined };
      shares_household_with: { Args: { p_user_id: string }; Returns: boolean };
      today_sp: { Args: Record<PropertyKey, never>; Returns: string };
      // 20261212100000_recurring.sql, 20261212110000_card.sql e 20261212120000_couple_settlement.sql
      // (escrito à mão no formato do gerador; regenerar com `supabase gen types`).
      month_day: { Args: { p_month: string; p_day: number }; Returns: string };
      current_month_key: { Args: Record<PropertyKey, never>; Returns: string };
      generate_recurring: { Args: { p_month: string }; Returns: number };
      month_name_pt: { Args: { p_month: string }; Returns: string };
      card_bill_month: { Args: { p_closing_day: number; p_date: string }; Returns: string };
      add_card_purchase: {
        Args: {
          p_card: string;
          p_description: string;
          p_installment_cents: number;
          p_installments: number;
          p_responsible: Database['public']['Enums']['card_responsible'];
          p_third_party: string | null;
          p_category: string | null;
          p_purchase_date: string;
        };
        Returns: string;
      };
      card_bill: {
        Args: { p_card: string; p_month: string };
        Returns: {
          card_id: string;
          card_name: string;
          owner_id: string;
          owner_pix_key: string | null;
          closing_date: string;
          due_date: string;
          total_cents: number;
          third_party_cents: number;
          owner_cents: number;
          shared_cents: number;
          third_party_pct: number | null;
          owner_pct: number | null;
          shared_pct: number | null;
          third_party_id: string | null;
          third_party_name: string | null;
          third_party_paid_cents: number;
          third_party_due_cents: number;
          item_count: number;
        }[];
      };
      card_bill_items: {
        Args: { p_card: string; p_month: string };
        Returns: {
          purchase_id: string;
          installment_id: string;
          description: string;
          label: string;
          number: number;
          installments: number;
          amount_cents: number;
          responsible: Database['public']['Enums']['card_responsible'];
          third_party_id: string | null;
          category_id: string | null;
          category_name: string | null;
          purchase_date: string;
        }[];
      };
      card_active_installments: {
        Args: { p_card: string; p_month: string };
        Returns: {
          purchase_id: string;
          description: string;
          installment_cents: number;
          installments: number;
          paid_count: number;
          paid_pct: number;
          last_bill_month: string;
          responsible: Database['public']['Enums']['card_responsible'];
        }[];
      };
      register_third_party_payment: { Args: { p_card: string; p_month: string }; Returns: number };
      couple_settlement_items: {
        Args: { p_month: string };
        Returns: {
          id: string;
          date: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          creditor: string;
          debtor: string;
          amount_cents: number;
          advanced_cents: number;
        }[];
      };
      couple_settlement: {
        Args: { p_month: string };
        Returns: {
          debtor: string | null;
          creditor: string | null;
          net_cents: number;
          item_count: number;
        }[];
      };
      settle_couple: { Args: { p_month: string }; Returns: number };
      savings_box_balance: { Args: { p_box: string | null }; Returns: number };
      savings_boxes_overview: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string | null;
          owner_id: string | null;
          name: string;
          institution: string | null;
          goal_cents: number | null;
          saved_cents: number;
          withdrawn_cents: number;
          balance_cents: number;
          goal_pct: number | null;
          goal_remaining_cents: number | null;
          total_cents: number;
        }[];
      };
      savings_box_history: {
        Args: { p_box: string | null };
        Returns: {
          id: string;
          date: string;
          competence_month: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          description: string;
          owner_id: string;
          amount_cents: number;
          signed_cents: number;
          balance_after_cents: number | null;
        }[];
      };
      savings_deposit: {
        Args: { p_box: string; p_amount_cents: number; p_date?: string | null; p_competence_month?: string | null };
        Returns: string;
      };
      savings_withdraw: {
        Args: { p_box: string; p_amount_cents: number; p_date?: string | null; p_competence_month?: string | null };
        Returns: string;
      };
      delete_savings_box: { Args: { p_box: string }; Returns: undefined };
      account_lines: {
        Args: { p_month: string };
        Returns: {
          id: string;
          date: string;
          created_at: string;
          competence_month: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          payment_method: Database['public']['Enums']['payment_method'];
          category_name: string | null;
          amount_cents: number;
          signed_cents: number;
          reconciled: boolean;
          counts_in_month: boolean;
          off_month: boolean;
        }[];
      };
      account_calculated_balance: { Args: { p_month: string }; Returns: number | null };
      reconciliation: {
        Args: { p_month: string };
        Returns: {
          has_record: boolean;
          opening_balance_cents: number | null;
          suggested_opening_cents: number | null;
          income_cents: number;
          expense_cents: number;
          calculated_cents: number | null;
          bank_balance_cents: number | null;
          bank_balance_at: string | null;
          difference_cents: number | null;
          planned_income_cents: number;
          planned_expense_cents: number;
          projection_cents: number | null;
          done_count: number;
          reconciled_count: number;
          off_month_count: number;
        }[];
      };
      save_reconciliation: {
        Args: {
          p_month: string;
          p_opening_balance_cents: number;
          p_bank_balance_cents?: number | null;
          p_bank_balance_at?: string | null;
        };
        Returns: undefined;
      };
      // 20261211190000_home.sql (escrito à mão no formato do gerador; regenerar com `supabase gen types`).
      share_cents: {
        Args: {
          p_amount: number;
          p_scope: Database['public']['Enums']['transaction_scope'];
          p_owner: string;
          p_owner_pct: number;
          p_person: string;
        };
        Returns: number;
      };
      signed_cents: {
        Args: { p_kind: Database['public']['Enums']['transaction_kind']; p_cents: number };
        Returns: number;
      };
      entries_for_view: {
        Args: { p_month: string; p_person?: string | null };
        Returns: {
          id: string;
          date: string;
          created_at: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          payment_method: Database['public']['Enums']['payment_method'];
          category_id: string | null;
          owner_id: string;
          paid_by: string;
          scope: Database['public']['Enums']['transaction_scope'];
          owner_share_pct: number | null;
          is_refund: boolean;
          third_party_id: string | null;
          savings_box_id: string | null;
          reconciled: boolean;
          amount_cents: number;
          view_cents: number;
        }[];
      };
      home_summary: {
        Args: { p_month: string; p_person?: string | null };
        Returns: {
          income_cents: number;
          refunds_cents: number;
          savings_in_cents: number;
          base_cents: number;
          spent_cents: number;
          committed_cents: number;
          free_cents: number;
          spent_pct: number | null;
          committed_pct: number | null;
          savings_balance_cents: number;
          savings_institutions: string[];
          fixed_total_cents: number;
          fixed_count: number;
          fixed_names: string[];
          settlement_debtor: string | null;
          settlement_creditor: string | null;
          settlement_cents: number;
          done_count: number;
          reconciled_count: number;
          bank_checked_at: string | null;
        }[];
      };
      month_entries: {
        Args: {
          p_month: string;
          p_person?: string | null;
          p_status?: Database['public']['Enums']['transaction_status'] | null;
        };
        Returns: {
          id: string;
          date: string;
          competence_month: string;
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          status: Database['public']['Enums']['transaction_status'];
          payment_method: Database['public']['Enums']['payment_method'];
          category_id: string | null;
          category_name: string | null;
          owner_id: string;
          paid_by: string;
          scope: Database['public']['Enums']['transaction_scope'];
          owner_share_pct: number | null;
          is_refund: boolean;
          savings_box_id: string | null;
          amount_cents: number;
          view_cents: number;
          signed_view_cents: number;
          day_total_cents: number;
        }[];
      };
      budget_by_category: {
        Args: { p_month: string; p_person?: string | null };
        Returns: {
          category_id: string | null;
          name: string;
          expected_cents: number;
          spent_cents: number;
          spent_pct: number | null;
        }[];
      };
      set_budget: {
        Args: { p_month: string; p_owner: string | null; p_category: string; p_expected_cents: number };
        Returns: undefined;
      };
      copy_budgets_from_previous_month: {
        Args: { p_month: string; p_owner?: string | null };
        Returns: number;
      };
      description_suggestions: {
        Args: { p_query: string; p_limit?: number };
        Returns: {
          description: string;
          kind: Database['public']['Enums']['transaction_kind'];
          category_id: string | null;
          category_name: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
        }[];
      };
    };
    Enums: {
      attachment_kind: 'receipt' | 'invoice' | 'payslip' | 'bank_statement' | 'card_bill' | 'other';
      card_responsible: 'owner' | 'shared' | 'third_party';
      category_kind: 'income' | 'expense';
      debt_status: 'active' | 'paid';
      household_role: 'owner' | 'member';
      payment_method: 'debit' | 'credit' | 'pix' | 'cash' | 'savings';
      profile_color: 'terracotta' | 'forest';
      transaction_kind: 'income' | 'expense' | 'savings_in' | 'savings_out' | 'settlement';
      transaction_scope: 'personal' | 'shared';
      transaction_status: 'done' | 'planned';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      attachment_kind: ['receipt', 'invoice', 'payslip', 'bank_statement', 'card_bill', 'other'],
      card_responsible: ['owner', 'shared', 'third_party'],
      category_kind: ['income', 'expense'],
      debt_status: ['active', 'paid'],
      household_role: ['owner', 'member'],
      payment_method: ['debit', 'credit', 'pix', 'cash', 'savings'],
      profile_color: ['terracotta', 'forest'],
      transaction_kind: ['income', 'expense', 'savings_in', 'savings_out', 'settlement'],
      transaction_scope: ['personal', 'shared'],
      transaction_status: ['done', 'planned'],
    },
  },
} as const;
