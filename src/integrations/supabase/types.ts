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
      app_records: {
        Row: {
          collection: string
          created_at: string
          data: NonNullable<Json>
          id: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collection: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          project_id: string
          updated_at?: string
        }
        Update: {
          collection?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      app_user_connections: {
        Row: {
          account_label: string | null
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          reconnect_required: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_label?: string | null
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          reconnect_required?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          account_label?: string | null
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          reconnect_required?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      automations: {
        Row: {
          action: string
          action_config: NonNullable<Json>
          action_type: string
          created_at: string
          enabled: boolean
          id: string
          last_error: string | null
          last_run_at: string | null
          last_status: string | null
          name: string
          project_id: string
          run_count: number
          trigger_config: string | null
          trigger_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          action_config?: NonNullable<Json>
          action_type?: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          last_status?: string | null
          name: string
          project_id: string
          run_count?: number
          trigger_config?: string | null
          trigger_type?: string
        }
        Update: {
          action?: string
          action_config?: NonNullable<Json>
          action_type?: string
          created_at?: string
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          last_status?: string | null
          name?: string
          project_id?: string
          run_count?: number
          trigger_config?: string | null
          trigger_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "automations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachments: NonNullable<Json>
          content: string
          created_at: string
          id: string
          mode: string
          project_id: string
          role: string
          suggestions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          content: string
          created_at?: string
          id?: string
          mode?: string
          project_id: string
          role: string
          suggestions?: NonNullable<Json>
        }
        Update: {
          attachments?: NonNullable<Json>
          content?: string
          created_at?: string
          id?: string
          mode?: string
          project_id?: string
          role?: string
          suggestions?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_events: {
        Row: {
          action: string
          created_at: string
          detail: string | null
          id: string
          project_id: string
          provider: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          detail?: string | null
          id?: string
          project_id: string
          provider: string
          source?: string
          status?: string
        }
        Update: {
          action?: string
          created_at?: string
          detail?: string | null
          id?: string
          project_id?: string
          provider?: string
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          config: NonNullable<Json>
          connected_at: string
          connected_by: string | null
          id: string
          project_id: string
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          connected_at?: string
          connected_by?: string | null
          id?: string
          project_id: string
          provider: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          connected_at?: string
          connected_by?: string | null
          id?: string
          project_id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          project_id: string
          referrer: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          referrer?: string | null
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          referrer?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "page_views_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      project_members: {
        Row: {
          created_at: string
          email: string
          id: string
          project_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          project_id: string
          role?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          project_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_versions: {
        Row: {
          created_at: string
          html: string
          id: string
          project_id: string
          prompt: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html: string
          id?: string
          project_id: string
          prompt?: string | null
        }
        Update: {
          created_at?: string
          html?: string
          id?: string
          project_id?: string
          prompt?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          custom_domain: string | null
          description: string | null
          html: string | null
          id: string
          name: string
          owner_id: string
          plugins: string[]
          published: boolean
          published_at: string | null
          skills: string[]
          slug: string | null
          style: NonNullable<Json>
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_domain?: string | null
          description?: string | null
          html?: string | null
          id?: string
          name?: string
          owner_id: string
          plugins?: string[]
          published?: boolean
          published_at?: string | null
          skills?: string[]
          slug?: string | null
          style?: NonNullable<Json>
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          custom_domain?: string | null
          description?: string | null
          html?: string | null
          id?: string
          name?: string
          owner_id?: string
          plugins?: string[]
          published?: boolean
          published_at?: string | null
          skills?: string[]
          slug?: string | null
          style?: NonNullable<Json>
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      skills: {
        Row: {
          author_name: string
          created_at: string
          description: string
          id: string
          instructions: string
          name: string
          owner_id: string
          title: string
          updated_at: string
          uses: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          created_at?: string
          description?: string
          id?: string
          instructions: string
          name: string
          owner_id: string
          title: string
          updated_at?: string
          uses?: number
          visibility?: string
        }
        Update: {
          author_name?: string
          created_at?: string
          description?: string
          id?: string
          instructions?: string
          name?: string
          owner_id?: string
          title?: string
          updated_at?: string
          uses?: number
          visibility?: string
        }
        Relationships: []
      }
      template_purchases: {
        Row: {
          created_at: string
          intent_id: string
          template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          intent_id: string
          template_id: string
        }
        Update: {
          created_at?: string
          intent_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_purchases_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_sources: {
        Row: {
          html: string
          template_id: string
        }
        ComputedFields: never
        Insert: {
          html: string
          template_id: string
        }
        Update: {
          html?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_sources_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: true
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          author_id: string | null
          author_name: string
          category: string
          created_at: string
          currency: string
          description: string
          html: string
          id: string
          name: string
          price_fils: number | null
          price_label: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string
          category?: string
          created_at?: string
          currency?: string
          description?: string
          html: string
          id?: string
          name: string
          price_fils?: number | null
          price_label?: string
          uses?: number
        }
        Update: {
          author_id?: string | null
          author_name?: string
          category?: string
          created_at?: string
          currency?: string
          description?: string
          html?: string
          id?: string
          name?: string
          price_fils?: number | null
          price_label?: string
          uses?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bump_skill_uses: { Args: { _sid: string }; Returns: undefined }
      bump_template_uses: { Args: { _tid: string }; Returns: undefined }
      can_edit_project: { Args: { _pid: string }; Returns: boolean }
      can_view_project: { Args: { _pid: string }; Returns: boolean }
      get_public_app: {
        Args: { _slug: string }
        Returns: {
          description: string
          html: string
          name: string
        }[]
      }
      log_app_view: {
        Args: { _referrer: string; _slug: string; _visitor: string }
        Returns: undefined
      }
      project_id_from_path: { Args: { _name: string }; Returns: string }
      project_role: { Args: { _pid: string }; Returns: string }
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
