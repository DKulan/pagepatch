export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      assets: {
        Row: {
          bytes: number
          created_at: string
          delivery_path: string
          height: number
          id: string
          lifecycle: Database["public"]["Enums"]["asset_lifecycle"]
          mime: string
          objects_deleted_at: string | null
          owner_id: string | null
          renditions: Json
          sha256: string
          storage_path: string
          width: number
        }
        Insert: {
          bytes: number
          created_at?: string
          delivery_path: string
          height: number
          id?: string
          lifecycle?: Database["public"]["Enums"]["asset_lifecycle"]
          mime: string
          objects_deleted_at?: string | null
          owner_id?: string | null
          renditions?: Json
          sha256: string
          storage_path: string
          width: number
        }
        Update: {
          bytes?: number
          created_at?: string
          delivery_path?: string
          height?: number
          id?: string
          lifecycle?: Database["public"]["Enums"]["asset_lifecycle"]
          mime?: string
          objects_deleted_at?: string | null
          owner_id?: string | null
          renditions?: Json
          sha256?: string
          storage_path?: string
          width?: number
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          actor_id: string
          changeset_id: string
          created_at: string
          event_type: string
          id: string
          metadata: Json
        }
        Insert: {
          actor_id: string
          changeset_id: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
        }
        Update: {
          actor_id?: string
          changeset_id?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_changeset_id_fkey"
            columns: ["changeset_id"]
            isOneToOne: false
            referencedRelation: "changesets"
            referencedColumns: ["id"]
          },
        ]
      }
      changeset_items: {
        Row: {
          base_revision_id: string
          changeset_id: string
          created_at: string
          id: string
          item_version: number
          proposed_data: Json
          published_revision_id: string | null
          region_id: string
          updated_at: string
        }
        Insert: {
          base_revision_id: string
          changeset_id: string
          created_at?: string
          id?: string
          item_version?: number
          proposed_data: Json
          published_revision_id?: string | null
          region_id: string
          updated_at?: string
        }
        Update: {
          base_revision_id?: string
          changeset_id?: string
          created_at?: string
          id?: string
          item_version?: number
          proposed_data?: Json
          published_revision_id?: string | null
          region_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "changeset_items_base_revision_id_region_id_fkey"
            columns: ["base_revision_id", "region_id"]
            isOneToOne: false
            referencedRelation: "content_revisions"
            referencedColumns: ["id", "region_id"]
          },
          {
            foreignKeyName: "changeset_items_changeset_id_fkey"
            columns: ["changeset_id"]
            isOneToOne: false
            referencedRelation: "changesets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "changeset_items_published_revision_id_fkey"
            columns: ["published_revision_id"]
            isOneToOne: false
            referencedRelation: "content_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "changeset_items_published_revision_id_fkey"
            columns: ["published_revision_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["revision_id"]
          },
          {
            foreignKeyName: "changeset_items_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "content_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "changeset_items_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["region_id"]
          },
        ]
      }
      changesets: {
        Row: {
          created_at: string
          draft_version: number
          id: string
          owner_id: string
          published_at: string | null
          rejected_at: string | null
          restores_changeset_id: string | null
          status: Database["public"]["Enums"]["changeset_status"]
          summary: string
          title: string
          updated_at: string
          validated_at: string | null
          validation_result: Json | null
        }
        Insert: {
          created_at?: string
          draft_version?: number
          id?: string
          owner_id: string
          published_at?: string | null
          rejected_at?: string | null
          restores_changeset_id?: string | null
          status?: Database["public"]["Enums"]["changeset_status"]
          summary?: string
          title: string
          updated_at?: string
          validated_at?: string | null
          validation_result?: Json | null
        }
        Update: {
          created_at?: string
          draft_version?: number
          id?: string
          owner_id?: string
          published_at?: string | null
          rejected_at?: string | null
          restores_changeset_id?: string | null
          status?: Database["public"]["Enums"]["changeset_status"]
          summary?: string
          title?: string
          updated_at?: string
          validated_at?: string | null
          validation_result?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "changesets_restores_changeset_id_fkey"
            columns: ["restores_changeset_id"]
            isOneToOne: false
            referencedRelation: "changesets"
            referencedColumns: ["id"]
          },
        ]
      }
      content_regions: {
        Row: {
          audience_tags: string[]
          constraints: Json
          created_at: string
          current_revision_id: string
          id: string
          is_editable: boolean
          kind: Database["public"]["Enums"]["content_region_kind"]
          label: string
          page_id: string
          region_key: string
          schema_version: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          audience_tags?: string[]
          constraints?: Json
          created_at?: string
          current_revision_id: string
          id?: string
          is_editable?: boolean
          kind: Database["public"]["Enums"]["content_region_kind"]
          label: string
          page_id: string
          region_key: string
          schema_version?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          audience_tags?: string[]
          constraints?: Json
          created_at?: string
          current_revision_id?: string
          id?: string
          is_editable?: boolean
          kind?: Database["public"]["Enums"]["content_region_kind"]
          label?: string
          page_id?: string
          region_key?: string
          schema_version?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_regions_current_revision_fkey"
            columns: ["current_revision_id"]
            isOneToOne: true
            referencedRelation: "content_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_regions_current_revision_fkey"
            columns: ["current_revision_id"]
            isOneToOne: true
            referencedRelation: "published_content"
            referencedColumns: ["revision_id"]
          },
          {
            foreignKeyName: "content_regions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_regions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["page_id"]
          },
        ]
      }
      content_revisions: {
        Row: {
          change_note: string
          created_at: string
          created_by: string | null
          data: Json
          id: string
          region_id: string
          revision_number: number
        }
        Insert: {
          change_note?: string
          created_at?: string
          created_by?: string | null
          data: Json
          id?: string
          region_id: string
          revision_number: number
        }
        Update: {
          change_note?: string
          created_at?: string
          created_by?: string | null
          data?: Json
          id?: string
          region_id?: string
          revision_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "content_revisions_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "content_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_revisions_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["region_id"]
          },
        ]
      }
      image_proposals: {
        Row: {
          alt_text: string
          base_revision_id: string
          candidate_asset_id: string
          changeset_id: string
          created_at: string
          decided_at: string | null
          id: string
          owner_id: string
          region_id: string
          source_metadata: Json
          status: Database["public"]["Enums"]["image_proposal_status"]
          transform: Json
          upload_intent_id: string
          warnings: Json
        }
        Insert: {
          alt_text: string
          base_revision_id: string
          candidate_asset_id: string
          changeset_id: string
          created_at?: string
          decided_at?: string | null
          id?: string
          owner_id: string
          region_id: string
          source_metadata: Json
          status?: Database["public"]["Enums"]["image_proposal_status"]
          transform: Json
          upload_intent_id: string
          warnings?: Json
        }
        Update: {
          alt_text?: string
          base_revision_id?: string
          candidate_asset_id?: string
          changeset_id?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          owner_id?: string
          region_id?: string
          source_metadata?: Json
          status?: Database["public"]["Enums"]["image_proposal_status"]
          transform?: Json
          upload_intent_id?: string
          warnings?: Json
        }
        Relationships: [
          {
            foreignKeyName: "image_proposals_base_revision_id_fkey"
            columns: ["base_revision_id"]
            isOneToOne: false
            referencedRelation: "content_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "image_proposals_base_revision_id_fkey"
            columns: ["base_revision_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["revision_id"]
          },
          {
            foreignKeyName: "image_proposals_candidate_asset_id_fkey"
            columns: ["candidate_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "image_proposals_changeset_id_fkey"
            columns: ["changeset_id"]
            isOneToOne: false
            referencedRelation: "changesets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "image_proposals_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "content_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "image_proposals_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "image_proposals_upload_intent_id_fkey"
            columns: ["upload_intent_id"]
            isOneToOne: true
            referencedRelation: "upload_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          created_at: string
          id: string
          is_published: boolean
          nav_label: string
          slug: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_published?: boolean
          nav_label: string
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_published?: boolean
          nav_label?: string
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          display_name?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      upload_intents: {
        Row: {
          alt_text: string
          changeset_id: string
          completed_at: string | null
          created_at: string
          declared_bytes: number | null
          declared_filename: string | null
          declared_mime: string | null
          error_code: string | null
          expires_at: string
          id: string
          object_path: string
          owner_id: string
          region_id: string
          status: Database["public"]["Enums"]["upload_intent_status"]
          upload_token_expires_at: string | null
        }
        Insert: {
          alt_text: string
          changeset_id: string
          completed_at?: string | null
          created_at?: string
          declared_bytes?: number | null
          declared_filename?: string | null
          declared_mime?: string | null
          error_code?: string | null
          expires_at: string
          id?: string
          object_path: string
          owner_id: string
          region_id: string
          status?: Database["public"]["Enums"]["upload_intent_status"]
          upload_token_expires_at?: string | null
        }
        Update: {
          alt_text?: string
          changeset_id?: string
          completed_at?: string | null
          created_at?: string
          declared_bytes?: number | null
          declared_filename?: string | null
          declared_mime?: string | null
          error_code?: string | null
          expires_at?: string
          id?: string
          object_path?: string
          owner_id?: string
          region_id?: string
          status?: Database["public"]["Enums"]["upload_intent_status"]
          upload_token_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "upload_intents_changeset_id_fkey"
            columns: ["changeset_id"]
            isOneToOne: false
            referencedRelation: "changesets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upload_intents_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "content_regions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upload_intents_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "published_content"
            referencedColumns: ["region_id"]
          },
        ]
      }
    }
    Views: {
      published_content: {
        Row: {
          audience_tags: string[] | null
          change_note: string | null
          constraints: Json | null
          data: Json | null
          is_editable: boolean | null
          kind: Database["public"]["Enums"]["content_region_kind"] | null
          label: string | null
          nav_label: string | null
          page_id: string | null
          page_slug: string | null
          page_sort_order: number | null
          page_title: string | null
          region_id: string | null
          region_key: string | null
          region_sort_order: number | null
          revision_created_at: string | null
          revision_id: string | null
          revision_number: number | null
          schema_version: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_image_proposal: {
        Args: {
          p_expected_draft_version: number
          p_expected_item_version: number
          p_owner_id: string
          p_proposal_id: string
        }
        Returns: {
          draft_version: number
          item_version: number
          proposal_status: Database["public"]["Enums"]["image_proposal_status"]
        }[]
      }
      cancel_image_proposal: {
        Args: { p_owner_id: string; p_proposal_id: string }
        Returns: Database["public"]["Enums"]["image_proposal_status"]
      }
      create_restore_changeset: {
        Args: { p_owner_id: string; p_source_changeset_id: string }
        Returns: {
          changeset_id: string
          draft_version: number
          status: Database["public"]["Enums"]["changeset_status"]
        }[]
      }
      publish_changeset: {
        Args: {
          p_changeset_id: string
          p_expected_draft_version: number
          p_manifest_hash: string
          p_owner_id: string
        }
        Returns: {
          published_at: string
          revision_count: number
          status: Database["public"]["Enums"]["changeset_status"]
        }[]
      }
      reject_changeset: {
        Args: {
          p_changeset_id: string
          p_expected_draft_version: number
          p_owner_id: string
        }
        Returns: {
          rejected_at: string
          status: Database["public"]["Enums"]["changeset_status"]
        }[]
      }
      reopen_stale_changeset: {
        Args: {
          p_changeset_id: string
          p_expected_draft_version: number
          p_owner_id: string
          p_validation_result: Json
        }
        Returns: {
          draft_version: number
          status: Database["public"]["Enums"]["changeset_status"]
        }[]
      }
      stage_changeset_item: {
        Args: {
          p_base_revision_id: string
          p_changeset_id: string
          p_expected_draft_version: number
          p_expected_item_version: number
          p_owner_id: string
          p_proposed_data: Json
          p_region_id: string
        }
        Returns: {
          draft_version: number
          item_version: number
        }[]
      }
      store_changeset_validation: {
        Args: {
          p_changeset_id: string
          p_expected_draft_version: number
          p_owner_id: string
          p_valid: boolean
          p_validation_result: Json
        }
        Returns: {
          draft_version: number
          status: Database["public"]["Enums"]["changeset_status"]
        }[]
      }
    }
    Enums: {
      app_role: "visitor" | "author"
      asset_lifecycle: "draft" | "published" | "orphaned"
      changeset_status: "draft" | "ready" | "published" | "rejected"
      content_region_kind:
        | "hero"
        | "image"
        | "metrics"
        | "feature_grid"
        | "section_intro"
        | "pricing_plan"
        | "policy_note"
        | "faq_item"
        | "cta"
      image_proposal_status: "pending" | "accepted" | "cancelled"
      upload_intent_status:
        | "pending"
        | "authorized"
        | "processing"
        | "processed"
        | "failed"
        | "expired"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["visitor", "author"],
      asset_lifecycle: ["draft", "published", "orphaned"],
      changeset_status: ["draft", "ready", "published", "rejected"],
      content_region_kind: [
        "hero",
        "image",
        "metrics",
        "feature_grid",
        "section_intro",
        "pricing_plan",
        "policy_note",
        "faq_item",
        "cta",
      ],
      image_proposal_status: ["pending", "accepted", "cancelled"],
      upload_intent_status: [
        "pending",
        "authorized",
        "processing",
        "processed",
        "failed",
        "expired",
      ],
    },
  },
} as const
