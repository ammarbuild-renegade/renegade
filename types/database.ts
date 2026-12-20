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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      applications: {
        Row: {
          answers: NonNullable<Json>
          company: string | null
          converted_client_id: string | null
          created_at: string
          email: string
          fit_reasoning: string | null
          fit_score: number | null
          full_name: string
          id: string
          linkedin_url: string | null
          monthly_revenue_usd: number | null
          scored_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          company?: string | null
          converted_client_id?: string | null
          created_at?: string
          email: string
          fit_reasoning?: string | null
          fit_score?: number | null
          full_name: string
          id?: string
          linkedin_url?: string | null
          monthly_revenue_usd?: number | null
          scored_at?: string | null
          status?: string
        }
        Update: {
          answers?: NonNullable<Json>
          company?: string | null
          converted_client_id?: string | null
          created_at?: string
          email?: string
          fit_reasoning?: string | null
          fit_score?: number | null
          full_name?: string
          id?: string
          linkedin_url?: string | null
          monthly_revenue_usd?: number | null
          scored_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_converted_client_id_fkey"
            columns: ["converted_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      blueprints: {
        Row: {
          audience: string
          client_id: string
          created_at: string
          edited_at: string | null
          generated_at: string
          point_of_view: NonNullable<Json>
          positioning: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          client_id: string
          created_at?: string
          edited_at?: string | null
          generated_at?: string
          point_of_view?: NonNullable<Json>
          positioning: string
        }
        Update: {
          audience?: string
          client_id?: string
          created_at?: string
          edited_at?: string | null
          generated_at?: string
          point_of_view?: NonNullable<Json>
          positioning?: string
        }
        Relationships: [
          {
            foreignKeyName: "blueprints_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_kits: {
        Row: {
          accent_color: string | null
          client_id: string
          font_name: string | null
          logo_path: string | null
          notes: string | null
          primary_color: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          client_id: string
          font_name?: string | null
          logo_path?: string | null
          notes?: string | null
          primary_color?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          client_id?: string
          font_name?: string | null
          logo_path?: string | null
          notes?: string | null
          primary_color?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_kits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_users: {
        Row: {
          client_id: string
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          email: string
          id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_users_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          company: string | null
          created_at: string
          id: string
          interview_booked_at: string | null
          name: string
          operator_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          id?: string
          interview_booked_at?: string | null
          name: string
          operator_id: string
          status?: string
        }
        Update: {
          company?: string | null
          created_at?: string
          id?: string
          interview_booked_at?: string | null
          name?: string
          operator_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          author_id: string | null
          body: string
          client_id: string
          created_at: string
          id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          client_id: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          client_id?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_tokens: {
        Row: {
          client_id: string
          created_at: string
          expires_at: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          expires_at: string
          token: string
          used_at?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          expires_at?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      operators: {
        Row: {
          booking_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          booking_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
        }
        Update: {
          booking_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      pillars: {
        Row: {
          client_id: string
          created_at: string
          description: string
          evidence: string
          id: string
          name: string
          r3_objective: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          description: string
          evidence: string
          id?: string
          name: string
          r3_objective: string
          sort_order?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          description?: string
          evidence?: string
          id?: string
          name?: string
          r3_objective?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "pillars_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      post_drafts: {
        Row: {
          chosen: boolean
          client_id: string
          content: string
          created_at: string
          id: string
          model: string
          post_id: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          chosen?: boolean
          client_id: string
          content: string
          created_at?: string
          id?: string
          model: string
          post_id: string
          provider: string
        }
        Update: {
          chosen?: boolean
          client_id?: string
          content?: string
          created_at?: string
          id?: string
          model?: string
          post_id?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_drafts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_drafts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_sources: {
        Row: {
          client_id: string
          post_id: string
          pov_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          post_id: string
          pov_id: string
        }
        Update: {
          client_id?: string
          post_id?: string
          pov_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_sources_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_sources_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_sources_pov_id_fkey"
            columns: ["pov_id"]
            isOneToOne: false
            referencedRelation: "pov_items"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          approved_at: string | null
          client_id: string
          content: string
          created_at: string
          edited_at: string | null
          format: string | null
          hook: string | null
          id: string
          pillar_id: string | null
          review_requested_at: string | null
          review_token: string | null
          status: string
          token_expires_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          client_id: string
          content: string
          created_at?: string
          edited_at?: string | null
          format?: string | null
          hook?: string | null
          id?: string
          pillar_id?: string | null
          review_requested_at?: string | null
          review_token?: string | null
          status?: string
          token_expires_at?: string | null
        }
        Update: {
          approved_at?: string | null
          client_id?: string
          content?: string
          created_at?: string
          edited_at?: string | null
          format?: string | null
          hook?: string | null
          id?: string
          pillar_id?: string | null
          review_requested_at?: string | null
          review_token?: string | null
          status?: string
          token_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_pillar_id_fkey"
            columns: ["pillar_id"]
            isOneToOne: false
            referencedRelation: "pillars"
            referencedColumns: ["id"]
          },
        ]
      }
      pov_items: {
        Row: {
          category: string | null
          client_id: string
          content: string
          created_at: string
          id: string
          quote: string
          source_id: string | null
          transcript_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          client_id: string
          content: string
          created_at?: string
          id?: string
          quote: string
          source_id?: string | null
          transcript_id?: string | null
        }
        Update: {
          category?: string | null
          client_id?: string
          content?: string
          created_at?: string
          id?: string
          quote?: string
          source_id?: string | null
          transcript_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pov_items_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pov_items_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "source_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pov_items_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      source_documents: {
        Row: {
          client_id: string
          content: string | null
          created_at: string
          embedding: string | null
          id: string
          storage_path: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: string | null
          created_at?: string
          embedding?: string | null
          id?: string
          storage_path?: string | null
          type: string
        }
        Update: {
          client_id?: string
          content?: string | null
          created_at?: string
          embedding?: string | null
          id?: string
          storage_path?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "source_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      transcripts: {
        Row: {
          client_id: string
          content: string
          created_at: string
          filename: string
          id: string
          item_count: number | null
          processed_at: string | null
          source_format: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content: string
          created_at?: string
          filename: string
          id?: string
          item_count?: number | null
          processed_at?: string | null
          source_format: string
          storage_path: string
        }
        Update: {
          client_id?: string
          content?: string
          created_at?: string
          filename?: string
          id?: string
          item_count?: number | null
          processed_at?: string | null
          source_format?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcripts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_cards: {
        Row: {
          banned_structures: NonNullable<Json>
          client_id: string
          created_at: string
          edited_at: string | null
          emoji_policy: string | null
          generated_at: string
          gold_set_ids: string[]
          post_length_pref: string | null
          sketch: string
        }
        ComputedFields: never
        Insert: {
          banned_structures?: NonNullable<Json>
          client_id: string
          created_at?: string
          edited_at?: string | null
          emoji_policy?: string | null
          generated_at?: string
          gold_set_ids?: string[]
          post_length_pref?: string | null
          sketch: string
        }
        Update: {
          banned_structures?: NonNullable<Json>
          client_id?: string
          created_at?: string
          edited_at?: string | null
          emoji_policy?: string | null
          generated_at?: string
          gold_set_ids?: string[]
          post_length_pref?: string | null
          sketch?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_cards_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_scores: {
        Row: {
          client_id: string
          cold_start: boolean
          composite: number
          created_at: string
          dimensions: NonNullable<Json>
          draft_id: string | null
          gold_set_size: number
          id: string
          post_id: string
          scored_by: string
          scoring_model: string
          written_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          cold_start?: boolean
          composite: number
          created_at?: string
          dimensions: NonNullable<Json>
          draft_id?: string | null
          gold_set_size?: number
          id?: string
          post_id: string
          scored_by: string
          scoring_model: string
          written_by?: string | null
        }
        Update: {
          client_id?: string
          cold_start?: boolean
          composite?: number
          created_at?: string
          dimensions?: NonNullable<Json>
          draft_id?: string | null
          gold_set_size?: number
          id?: string
          post_id?: string
          scored_by?: string
          scoring_model?: string
          written_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voice_scores_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_scores_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "post_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_scores_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      match_past_posts: {
        Args: { p_client_id: string; p_embedding: string; p_limit?: number }
        Returns: {
          content: string
          id: string
          similarity: number
        }[]
      }
      operator_owns_client: {
        Args: { target_client_id: string }
        Returns: boolean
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
