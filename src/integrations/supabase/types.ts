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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_data_access: {
        Row: {
          grantee_id: string
          id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          grantee_id: string
          id?: string
          owner_id: string
        }
        Update: {
          grantee_id?: string
          id?: string
          owner_id?: string
        }
        Relationships: []
      }
      contract_prices: {
        Row: {
          approved_at: string | null
          created_by: string | null
          id: string
          price_per_case: number
          source_file: string | null
          supplier_product_id: string
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_by?: string | null
          id?: string
          price_per_case: number
          source_file?: string | null
          supplier_product_id: string
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          approved_at?: string | null
          created_by?: string | null
          id?: string
          price_per_case?: number
          source_file?: string | null
          supplier_product_id?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_prices_supplier_product_id_fkey"
            columns: ["supplier_product_id"]
            isOneToOne: false
            referencedRelation: "supplier_products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          contract_price: number | null
          description: string | null
          diff_per_base_unit: number | null
          diff_percent: number | null
          id: string
          invoice_id: string
          match_method: string | null
          match_score: number | null
          matched_supplier_product_id: string | null
          note: string | null
          pack_size: number | null
          pack_unit: string | null
          price_per_case: number | null
          qty: number | null
          result: string | null
          supplier_code: string | null
          units_in_case: number | null
        }
        ComputedFields: never
        Insert: {
          contract_price?: number | null
          description?: string | null
          diff_per_base_unit?: number | null
          diff_percent?: number | null
          id?: string
          invoice_id: string
          match_method?: string | null
          match_score?: number | null
          matched_supplier_product_id?: string | null
          note?: string | null
          pack_size?: number | null
          pack_unit?: string | null
          price_per_case?: number | null
          qty?: number | null
          result?: string | null
          supplier_code?: string | null
          units_in_case?: number | null
        }
        Update: {
          contract_price?: number | null
          description?: string | null
          diff_per_base_unit?: number | null
          diff_percent?: number | null
          id?: string
          invoice_id?: string
          match_method?: string | null
          match_score?: number | null
          matched_supplier_product_id?: string | null
          note?: string | null
          pack_size?: number | null
          pack_unit?: string | null
          price_per_case?: number | null
          qty?: number | null
          result?: string | null
          supplier_code?: string | null
          units_in_case?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_matched_supplier_product_id_fkey"
            columns: ["matched_supplier_product_id"]
            isOneToOne: false
            referencedRelation: "supplier_products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          created_at: string | null
          created_by: string | null
          customer_name: string | null
          id: string
          image_path: string | null
          invoice_date: string | null
          invoice_number: string | null
          status: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          customer_name?: string | null
          id?: string
          image_path?: string | null
          invoice_date?: string | null
          invoice_number?: string | null
          status?: string
          supplier_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          customer_name?: string | null
          id?: string
          image_path?: string | null
          invoice_date?: string | null
          invoice_number?: string | null
          status?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      price_imports: {
        Row: {
          created_at: string | null
          created_by: string | null
          filename: string
          id: string
          rows_json: NonNullable<Json>
          status: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          filename: string
          id?: string
          rows_json: NonNullable<Json>
          status?: string
          supplier_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          filename?: string
          id?: string
          rows_json?: NonNullable<Json>
          status?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_imports_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      product_link_decisions: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          is_same: boolean
          product_id: string
          supplier_product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_same: boolean
          product_id: string
          supplier_product_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_same?: boolean
          product_id?: string
          supplier_product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_link_decisions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_link_decisions_supplier_product_id_fkey"
            columns: ["supplier_product_id"]
            isOneToOne: false
            referencedRelation: "supplier_products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_unit: string
          created_at: string | null
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          base_unit: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          base_unit?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      supplier_products: {
        Row: {
          created_by: string | null
          description: string
          id: string
          pack_size: number
          pack_unit: string
          product_id: string | null
          supplier_code: string
          supplier_id: string
          units_in_case: number
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          description: string
          id?: string
          pack_size: number
          pack_unit: string
          product_id?: string | null
          supplier_code: string
          supplier_id: string
          units_in_case?: number
        }
        Update: {
          created_by?: string | null
          description?: string
          id?: string
          pack_size?: number
          pack_unit?: string
          product_id?: string | null
          supplier_code?: string
          supplier_id?: string
          units_in_case?: number
        }
        Relationships: [
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: []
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
      [_ in never]: never
    }
    Functions: {
      can_access_account: { Args: { _owner: string }; Returns: boolean }
      file_account_id: {
        Args: { _name: string; _uploader: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "staff" | "manager"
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
      app_role: ["admin", "staff", "manager"],
    },
  },
} as const
