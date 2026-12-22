export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      adjustment_requests: {
        Row: {
          amount_paise: number;
          created_at: string;
          direction: string;
          id: string;
          reason: string;
          requested_by: string;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          transaction_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          created_at?: string;
          direction: string;
          id?: string;
          reason: string;
          requested_by: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id?: string | null;
          user_id: string;
        };
        Update: {
          amount_paise?: number;
          created_at?: string;
          direction?: string;
          id?: string;
          reason?: string;
          requested_by?: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "adjustment_requests_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "adjustment_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          action: string;
          admin_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          target_id: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          admin_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [];
      };
      admin_invites: {
        Row: {
          created_at: string;
          email: string;
          invited_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          invited_by?: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          created_at?: string;
          email?: string;
          invited_by?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [];
      };
      admin_roles: {
        Row: {
          created_at: string;
          granted_by: string | null;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          granted_by?: string | null;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          granted_by?: string | null;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          description: string;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      login_events: {
        Row: {
          created_at: string;
          id: string;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "login_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          kind: string;
          link: string | null;
          read_at: string | null;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_events: {
        Row: {
          created_at: string;
          event_id: string;
          event_type: string;
          id: string;
          note: string | null;
          payload: NonNullable<Json>;
          payment_order_id: string | null;
          processed: boolean;
          provider: string;
          signature_valid: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          event_type: string;
          id?: string;
          note?: string | null;
          payload?: NonNullable<Json>;
          payment_order_id?: string | null;
          processed?: boolean;
          provider: string;
          signature_valid?: boolean;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          event_type?: string;
          id?: string;
          note?: string | null;
          payload?: NonNullable<Json>;
          payment_order_id?: string | null;
          processed?: boolean;
          provider?: string;
          signature_valid?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_order_id_fkey";
            columns: ["payment_order_id"];
            isOneToOne: false;
            referencedRelation: "payment_orders";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_orders: {
        Row: {
          amount_paise: number;
          created_at: string;
          currency: string;
          failure_reason: string | null;
          id: string;
          idempotency_key: string;
          mode: string;
          paid_at: string | null;
          provider: string;
          provider_order_id: string | null;
          provider_payment_id: string | null;
          refund_reason: string | null;
          status: string;
          transaction_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          created_at?: string;
          currency?: string;
          failure_reason?: string | null;
          id?: string;
          idempotency_key: string;
          mode: string;
          paid_at?: string | null;
          provider: string;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          refund_reason?: string | null;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount_paise?: number;
          created_at?: string;
          currency?: string;
          failure_reason?: string | null;
          id?: string;
          idempotency_key?: string;
          mode?: string;
          paid_at?: string | null;
          provider?: string;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          refund_reason?: string | null;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_orders_transaction_fk";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_orders_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          handle: string;
          hide_balance: boolean;
          id: string;
          last_seen_at: string | null;
          notify_announcements: boolean;
          notify_transactions: boolean;
          phone: string | null;
          status: string;
          status_reason: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          handle: string;
          hide_balance?: boolean;
          id: string;
          last_seen_at?: string | null;
          notify_announcements?: boolean;
          notify_transactions?: boolean;
          phone?: string | null;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          handle?: string;
          hide_balance?: boolean;
          id?: string;
          last_seen_at?: string | null;
          notify_announcements?: boolean;
          notify_transactions?: boolean;
          phone?: string | null;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      support_tickets: {
        Row: {
          admin_reply: string | null;
          category: string;
          created_at: string;
          id: string;
          message: string;
          replied_by: string | null;
          status: string;
          subject: string;
          transaction_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_reply?: string | null;
          category?: string;
          created_at?: string;
          id?: string;
          message: string;
          replied_by?: string | null;
          status?: string;
          subject: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          admin_reply?: string | null;
          category?: string;
          created_at?: string;
          id?: string;
          message?: string;
          replied_by?: string | null;
          status?: string;
          subject?: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_tickets_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          amount_paise: number;
          category: string | null;
          completed_at: string | null;
          created_at: string;
          failure_reason: string | null;
          fee_paise: number;
          flag_reason: string | null;
          flagged: boolean;
          id: string;
          idempotency_key: string;
          initiated_by: string;
          is_demo: boolean;
          note: string | null;
          payment_order_id: string | null;
          receiver_handle: string | null;
          receiver_id: string | null;
          receiver_name: string;
          reference: string;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          sender_handle: string | null;
          sender_id: string | null;
          sender_name: string;
          status: string;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          category?: string | null;
          completed_at?: string | null;
          created_at?: string;
          failure_reason?: string | null;
          fee_paise?: number;
          flag_reason?: string | null;
          flagged?: boolean;
          id?: string;
          idempotency_key: string;
          initiated_by: string;
          is_demo?: boolean;
          note?: string | null;
          payment_order_id?: string | null;
          receiver_handle?: string | null;
          receiver_id?: string | null;
          receiver_name?: string;
          reference?: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          sender_handle?: string | null;
          sender_id?: string | null;
          sender_name?: string;
          status: string;
          type: string;
        };
        Update: {
          amount_paise?: number;
          category?: string | null;
          completed_at?: string | null;
          created_at?: string;
          failure_reason?: string | null;
          fee_paise?: number;
          flag_reason?: string | null;
          flagged?: boolean;
          id?: string;
          idempotency_key?: string;
          initiated_by?: string;
          is_demo?: boolean;
          note?: string | null;
          payment_order_id?: string | null;
          receiver_handle?: string | null;
          receiver_id?: string | null;
          receiver_name?: string;
          reference?: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          sender_handle?: string | null;
          sender_id?: string | null;
          sender_name?: string;
          status?: string;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_payment_order_id_fkey";
            columns: ["payment_order_id"];
            isOneToOne: false;
            referencedRelation: "payment_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_receiver_id_fkey";
            columns: ["receiver_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      wallet_ledger: {
        Row: {
          amount_paise: number;
          balance_after_paise: number;
          created_at: string;
          description: string;
          direction: string;
          entry_type: string;
          id: string;
          transaction_id: string;
          user_id: string;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          balance_after_paise: number;
          created_at?: string;
          description?: string;
          direction: string;
          entry_type: string;
          id?: string;
          transaction_id: string;
          user_id: string;
          wallet_id: string;
        };
        Update: {
          amount_paise?: number;
          balance_after_paise?: number;
          created_at?: string;
          description?: string;
          direction?: string;
          entry_type?: string;
          id?: string;
          transaction_id?: string;
          user_id?: string;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_ledger_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_ledger_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["id"];
          },
        ];
      };
      wallets: {
        Row: {
          balance_paise: number;
          created_at: string;
          currency: string;
          id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          balance_paise?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          balance_paise?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _audit: {
        Args: {
          _action: string;
          _details: Json;
          _target_id: string;
          _target_type: string;
        };
        Returns: undefined;
      };
      _credit_order: {
        Args: { _order_id: string; _provider_payment_id: string };
        Returns: Json;
      };
      _notify: {
        Args: {
          _body: string;
          _kind: string;
          _link: string;
          _title: string;
          _user: string;
        };
        Returns: undefined;
      };
      _require_role: {
        Args: { _roles: Database["public"]["Enums"]["app_role"][] };
        Returns: undefined;
      };
      _rupees: { Args: { _paise: number }; Returns: string };
      _setting_bool: {
        Args: { _default: boolean; _key: string };
        Returns: boolean;
      };
      _setting_int: {
        Args: { _default: number; _key: string };
        Returns: number;
      };
      admin_credit_wallet: {
        Args: {
          _user_id: string;
          _amount_paise: number;
          _sender_name: string;
          _reason: string;
          _idempotency_key: string;
        };
        Returns: Json;
      };
      admin_delete_invite: { Args: { _email: string }; Returns: undefined };
      admin_fail_order: {
        Args: { _order_id: string; _reason: string };
        Returns: undefined;
      };
      admin_grant_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: undefined;
      };
      admin_invite: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] };
        Returns: undefined;
      };
      admin_refund_order: {
        Args: { _order_id: string; _reason: string };
        Returns: undefined;
      };
      admin_reply_ticket: {
        Args: { _id: string; _reply: string; _status: string };
        Returns: undefined;
      };
      admin_request_adjustment: {
        Args: {
          _amount_paise: number;
          _direction: string;
          _reason: string;
          _user_id: string;
        };
        Returns: string;
      };
      admin_review_adjustment: {
        Args: { _approve: boolean; _id: string; _note: string };
        Returns: undefined;
      };
      admin_review_transaction: {
        Args: { _flag: boolean; _id: string; _note: string };
        Returns: undefined;
      };
      admin_revoke_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: undefined;
      };
      admin_send_notification: {
        Args: { _body: string; _title: string; _user_id: string };
        Returns: number;
      };
      admin_set_user_status: {
        Args: { _reason: string; _status: string; _user_id: string };
        Returns: undefined;
      };
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_update_setting: {
        Args: { _key: string; _value: Json };
        Returns: undefined;
      };
      cancel_payment_order: { Args: { _order_id: string }; Returns: undefined };
      claim_admin_invite: { Args: Record<PropertyKey, never>; Returns: boolean };
      confirm_demo_payment: { Args: { _order_id: string }; Returns: Json };
      create_payment_order: {
        Args: { _amount_paise: number; _idempotency_key: string };
        Returns: Json;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_staff: { Args: { _user_id: string }; Returns: boolean };
      lookup_recipient: {
        Args: { _handle: string };
        Returns: {
          full_name: string;
          handle: string;
          id: string;
        }[];
      };
      my_lifetime_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      my_monthly_summary: {
        Args: { _months?: number };
        Returns: {
          month: string;
          needs_paise: number;
          other_paise: number;
          received_paise: number;
          spent_paise: number;
          txn_count: number;
          wants_paise: number;
        }[];
      };
      record_login: { Args: { _user_agent: string }; Returns: undefined };
      search_recipients: {
        Args: { _q: string };
        Returns: { id: string; full_name: string; handle: string }[];
      };
      set_transaction_category: {
        Args: { _category: string; _transaction_id: string };
        Returns: undefined;
      };
      transfer_money: {
        Args: {
          _amount_paise: number;
          _category: string;
          _idempotency_key: string;
          _note: string;
          _receiver_handle: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      app_role: "super_admin" | "admin" | "support";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "admin", "support"],
    },
  },
} as const;
