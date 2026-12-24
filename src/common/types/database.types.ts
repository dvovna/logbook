export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      billing_snapshot_entries: {
        Row: {
          amount: number | null;
          billable: boolean;
          hourly_rate: number | null;
          minutes: number;
          slack_team_id: string;
          snapshot_id: string;
          time_entry_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount?: number | null;
          billable: boolean;
          hourly_rate?: number | null;
          minutes: number;
          slack_team_id: string;
          snapshot_id: string;
          time_entry_id: string;
        };
        Update: {
          amount?: number | null;
          billable?: boolean;
          hourly_rate?: number | null;
          minutes?: number;
          slack_team_id?: string;
          snapshot_id?: string;
          time_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'billing_snapshot_entries_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'billing_snapshot_entries_snapshot_id_fkey';
            columns: ['snapshot_id'];
            isOneToOne: false;
            referencedRelation: 'billing_snapshots';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'billing_snapshot_entries_time_entry_id_fkey';
            columns: ['time_entry_id'];
            isOneToOne: true;
            referencedRelation: 'time_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      billing_snapshots: {
        Row: {
          billable_minutes: number;
          client_id: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          id: string;
          invoiced_at: string | null;
          invoiced_by: string | null;
          period_end: string;
          period_start: string;
          slack_team_id: string;
          total_amount: number;
          total_minutes: number;
        };
        ComputedFields: never;
        Insert: {
          billable_minutes: number;
          client_id: string;
          created_at?: string;
          created_by?: string | null;
          currency: string;
          id?: string;
          invoiced_at?: string | null;
          invoiced_by?: string | null;
          period_end: string;
          period_start: string;
          slack_team_id: string;
          total_amount: number;
          total_minutes: number;
        };
        Update: {
          billable_minutes?: number;
          client_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: string;
          invoiced_at?: string | null;
          invoiced_by?: string | null;
          period_end?: string;
          period_start?: string;
          slack_team_id?: string;
          total_amount?: number;
          total_minutes?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'billing_snapshots_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'billing_snapshots_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'billing_snapshots_invoiced_by_fkey';
            columns: ['invoiced_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'billing_snapshots_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      clients: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          name: string;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          name?: string;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'clients_archived_by_fkey';
            columns: ['archived_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clients_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clients_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clients_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      google_domains: {
        Row: {
          added_by: string | null;
          created_at: string;
          domain: string;
          slack_team_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          created_at?: string;
          domain: string;
          slack_team_id: string;
        };
        Update: {
          added_by?: string | null;
          created_at?: string;
          domain?: string;
          slack_team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'google_domains_added_by_fkey';
            columns: ['added_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'google_domains_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      holidays: {
        Row: {
          country_code: string | null;
          created_at: string;
          created_by: string;
          date: string;
          id: string;
          is_company_custom: boolean;
          is_disabled: boolean;
          name: string;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
          vacation_policy_id: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          country_code?: string | null;
          created_at?: string;
          created_by: string;
          date: string;
          id?: string;
          is_company_custom?: boolean;
          is_disabled?: boolean;
          name: string;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id: string;
          year: number;
        };
        Update: {
          country_code?: string | null;
          created_at?: string;
          created_by?: string;
          date?: string;
          id?: string;
          is_company_custom?: boolean;
          is_disabled?: boolean;
          name?: string;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'holidays_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'holidays_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'holidays_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'holidays_vacation_policy_id_fkey';
            columns: ['vacation_policy_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_policies';
            referencedColumns: ['id'];
          },
        ];
      };
      leave_balances: {
        Row: {
          balance_on: string;
          bonus_days_left: number | null;
          created_at: string;
          days_left: number | null;
          id: string;
          set_by: string | null;
          slack_team_id: string;
          updated_at: string;
          upload_id: string | null;
          user_id: string;
          working_days_left: number | null;
        };
        ComputedFields: never;
        Insert: {
          balance_on: string;
          bonus_days_left?: number | null;
          created_at?: string;
          days_left?: number | null;
          id?: string;
          set_by?: string | null;
          slack_team_id: string;
          updated_at?: string;
          upload_id?: string | null;
          user_id: string;
          working_days_left?: number | null;
        };
        Update: {
          balance_on?: string;
          bonus_days_left?: number | null;
          created_at?: string;
          days_left?: number | null;
          id?: string;
          set_by?: string | null;
          slack_team_id?: string;
          updated_at?: string;
          upload_id?: string | null;
          user_id?: string;
          working_days_left?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_balances_set_by_fkey';
            columns: ['set_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_balances_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_balances_upload_id_fkey';
            columns: ['upload_id'];
            isOneToOne: false;
            referencedRelation: 'leave_file_uploads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_balances_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      leave_file_uploads: {
        Row: {
          applied_at: string | null;
          created_at: string;
          file_name: string;
          id: string;
          kind: string;
          message_channel: string | null;
          message_ts: string | null;
          plan_digest: string;
          rows: NonNullable<Json>;
          slack_team_id: string;
          status: string;
          undo: Json | null;
          undone_at: string | null;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          created_at?: string;
          file_name: string;
          id?: string;
          kind: string;
          message_channel?: string | null;
          message_ts?: string | null;
          plan_digest: string;
          rows: NonNullable<Json>;
          slack_team_id: string;
          status: string;
          undo?: Json | null;
          undone_at?: string | null;
          uploaded_by?: string | null;
        };
        Update: {
          applied_at?: string | null;
          created_at?: string;
          file_name?: string;
          id?: string;
          kind?: string;
          message_channel?: string | null;
          message_ts?: string | null;
          plan_digest?: string;
          rows?: NonNullable<Json>;
          slack_team_id?: string;
          status?: string;
          undo?: Json | null;
          undone_at?: string | null;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'leave_file_uploads_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leave_file_uploads_uploaded_by_fkey';
            columns: ['uploaded_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      new_person_prompts: {
        Row: {
          channel: string;
          closed_at: string | null;
          created_at: string;
          id: string;
          recipient_slack_id: string;
          slack_team_id: string;
          ts: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          recipient_slack_id: string;
          slack_team_id: string;
          ts: string;
          user_id: string;
        };
        Update: {
          channel?: string;
          closed_at?: string | null;
          created_at?: string;
          id?: string;
          recipient_slack_id?: string;
          slack_team_id?: string;
          ts?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'new_person_prompts_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'new_person_prompts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      project_teams: {
        Row: {
          project_id: string;
          slack_team_id: string;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          project_id: string;
          slack_team_id: string;
          team_id: string;
        };
        Update: {
          project_id?: string;
          slack_team_id?: string;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'team_projects_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'team_projects_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'team_projects_team_id_fkey';
            columns: ['team_id'];
            isOneToOne: false;
            referencedRelation: 'teams';
            referencedColumns: ['id'];
          },
        ];
      };
      project_user_rates: {
        Row: {
          created_at: string;
          created_by: string | null;
          hourly_rate: number;
          project_id: string;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          hourly_rate: number;
          project_id: string;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          hourly_rate?: number;
          project_id?: string;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'project_user_rates_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_user_rates_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_user_rates_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_user_rates_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'project_user_rates_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      project_users: {
        Row: {
          project_id: string;
          slack_team_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          project_id: string;
          slack_team_id: string;
          user_id: string;
        };
        Update: {
          project_id?: string;
          slack_team_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_projects_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_projects_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_projects_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      projects: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          billable: boolean;
          client_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          hourly_rate: number | null;
          id: string;
          name: string;
          slack_team_id: string;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          billable?: boolean;
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hourly_rate?: number | null;
          id?: string;
          name: string;
          slack_team_id: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          billable?: boolean;
          client_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hourly_rate?: number | null;
          id?: string;
          name?: string;
          slack_team_id?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_archived_by_fkey';
            columns: ['archived_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'projects_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      receipt_files: {
        Row: {
          content: string;
          receipt_id: string;
          slack_team_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          receipt_id: string;
          slack_team_id: string;
        };
        Update: {
          content?: string;
          receipt_id?: string;
          slack_team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'receipt_files_receipt_id_fkey';
            columns: ['receipt_id'];
            isOneToOne: true;
            referencedRelation: 'receipts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'receipt_files_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      receipts: {
        Row: {
          amount_cents: number | null;
          comment: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          file_deleted_at: string | null;
          file_name: string;
          id: string;
          mime_type: string;
          month: string | null;
          reimbursement_id: string | null;
          rejection_reason: string | null;
          sha256: string;
          size_bytes: number;
          slack_file_id: string;
          slack_team_id: string;
          status: string;
          submitted_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents?: number | null;
          comment?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          file_deleted_at?: string | null;
          file_name: string;
          id?: string;
          mime_type: string;
          month?: string | null;
          reimbursement_id?: string | null;
          rejection_reason?: string | null;
          sha256: string;
          size_bytes: number;
          slack_file_id: string;
          slack_team_id: string;
          status?: string;
          submitted_at?: string | null;
          user_id: string;
        };
        Update: {
          amount_cents?: number | null;
          comment?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          file_deleted_at?: string | null;
          file_name?: string;
          id?: string;
          mime_type?: string;
          month?: string | null;
          reimbursement_id?: string | null;
          rejection_reason?: string | null;
          sha256?: string;
          size_bytes?: number;
          slack_file_id?: string;
          slack_team_id?: string;
          status?: string;
          submitted_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'receipts_decided_by_fkey';
            columns: ['decided_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'receipts_reimbursement_id_fkey';
            columns: ['reimbursement_id'];
            isOneToOne: false;
            referencedRelation: 'reimbursements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'receipts_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'receipts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      reimbursement_opt_outs: {
        Row: {
          reimbursement_id: string;
          slack_team_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          reimbursement_id: string;
          slack_team_id: string;
          user_id: string;
        };
        Update: {
          reimbursement_id?: string;
          slack_team_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reimbursement_opt_outs_reimbursement_id_fkey';
            columns: ['reimbursement_id'];
            isOneToOne: false;
            referencedRelation: 'reimbursements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reimbursement_opt_outs_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reimbursement_opt_outs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      reimbursement_reminders: {
        Row: {
          created_at: string;
          kind: string;
          month: string;
          reimbursement_id: string;
          slack_team_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          kind: string;
          month: string;
          reimbursement_id: string;
          slack_team_id: string;
        };
        Update: {
          created_at?: string;
          kind?: string;
          month?: string;
          reimbursement_id?: string;
          slack_team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reimbursement_reminders_reimbursement_id_fkey';
            columns: ['reimbursement_id'];
            isOneToOne: false;
            referencedRelation: 'reimbursements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reimbursement_reminders_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      reimbursements: {
        Row: {
          archived_at: string | null;
          created_at: string;
          due_day: number;
          id: string;
          limit_cents: number | null;
          name: string;
          slack_team_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          due_day: number;
          id?: string;
          limit_cents?: number | null;
          name: string;
          slack_team_id: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          due_day?: number;
          id?: string;
          limit_cents?: number | null;
          name?: string;
          slack_team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reimbursements_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      request_workflow_step_comments: {
        Row: {
          comment: string;
          created_at: string;
          created_by: string;
          id: string;
          request_id: string;
          slack_team_id: string;
          slack_user_id: string;
          step_id: string;
          step_level: number;
        };
        ComputedFields: never;
        Insert: {
          comment: string;
          created_at?: string;
          created_by: string;
          id?: string;
          request_id: string;
          slack_team_id: string;
          slack_user_id: string;
          step_id: string;
          step_level: number;
        };
        Update: {
          comment?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          request_id?: string;
          slack_team_id?: string;
          slack_user_id?: string;
          step_id?: string;
          step_level?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'request_workflow_step_comments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'request_workflow_step_comments_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'request_workflow_step_comments_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'request_workflow_step_comments_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'request_workflow_steps';
            referencedColumns: ['id'];
          },
        ];
      };
      request_workflow_steps: {
        Row: {
          completed_at: string | null;
          created_at: string;
          id: string;
          processed_at: string | null;
          request_id: string;
          slack_channel_id: string | null;
          slack_message_ts: string | null;
          slack_team_id: string;
          slack_user_id: string | null;
          step_data: NonNullable<Json>;
          step_level: number;
          step_type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          processed_at?: string | null;
          request_id: string;
          slack_channel_id?: string | null;
          slack_message_ts?: string | null;
          slack_team_id: string;
          slack_user_id?: string | null;
          step_data?: NonNullable<Json>;
          step_level: number;
          step_type: string;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          processed_at?: string | null;
          request_id?: string;
          slack_channel_id?: string | null;
          slack_message_ts?: string | null;
          slack_team_id?: string;
          slack_user_id?: string | null;
          step_data?: NonNullable<Json>;
          step_level?: number;
          step_type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'request_workflow_steps_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_requests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'request_workflow_steps_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      rule_sets: {
        Row: {
          approval_notification_recipients: string[];
          created_at: string;
          hr_approvers: string[];
          hr_approvers_rule: string;
          id: string;
          is_default: boolean;
          name: string | null;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
          vacation_policy_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          approval_notification_recipients?: string[];
          created_at?: string;
          hr_approvers?: string[];
          hr_approvers_rule?: string;
          id?: string;
          is_default?: boolean;
          name?: string | null;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id?: string | null;
        };
        Update: {
          approval_notification_recipients?: string[];
          created_at?: string;
          hr_approvers?: string[];
          hr_approvers_rule?: string;
          id?: string;
          is_default?: boolean;
          name?: string | null;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'rule_sets_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rule_sets_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rule_sets_vacation_policy_id_fkey';
            columns: ['vacation_policy_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_policies';
            referencedColumns: ['id'];
          },
        ];
      };
      slack_event_receipts: {
        Row: {
          event_id: string;
          received_at: string;
          slack_team_id: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          received_at: string;
          slack_team_id: string;
        };
        Update: {
          event_id?: string;
          received_at?: string;
          slack_team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'slack_event_receipts_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      slack_teams: {
        Row: {
          absence_check_date: string | null;
          approver_reminder_day: string | null;
          approver_reminder_week: string | null;
          created_at: string;
          currency: string;
          id: string;
          keep_without_slack: boolean;
          members_imported_at: string | null;
          members_synced_at: string | null;
          name: string;
          slack_id: string;
          slack_refresh_token: string | null;
          slack_token: string | null;
          slack_token_expires_at: string | null;
          team_told_at: string | null;
          time_off_enabled: boolean;
          time_off_minutes_per_day: number;
          time_reminder_day: string | null;
          time_reminder_week: string | null;
          uninstalled_at: string | null;
          web_seen_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          absence_check_date?: string | null;
          approver_reminder_day?: string | null;
          approver_reminder_week?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          keep_without_slack?: boolean;
          members_imported_at?: string | null;
          members_synced_at?: string | null;
          name: string;
          slack_id: string;
          slack_refresh_token?: string | null;
          slack_token?: string | null;
          slack_token_expires_at?: string | null;
          team_told_at?: string | null;
          time_off_enabled?: boolean;
          time_off_minutes_per_day?: number;
          time_reminder_day?: string | null;
          time_reminder_week?: string | null;
          uninstalled_at?: string | null;
          web_seen_at?: string | null;
        };
        Update: {
          absence_check_date?: string | null;
          approver_reminder_day?: string | null;
          approver_reminder_week?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          keep_without_slack?: boolean;
          members_imported_at?: string | null;
          members_synced_at?: string | null;
          name?: string;
          slack_id?: string;
          slack_refresh_token?: string | null;
          slack_token?: string | null;
          slack_token_expires_at?: string | null;
          team_told_at?: string | null;
          time_off_enabled?: boolean;
          time_off_minutes_per_day?: number;
          time_reminder_day?: string | null;
          time_reminder_week?: string | null;
          uninstalled_at?: string | null;
          web_seen_at?: string | null;
        };
        Relationships: [];
      };
      team_file_uploads: {
        Row: {
          applied_at: string | null;
          created_at: string;
          file_name: string;
          id: string;
          message_channel: string | null;
          message_ts: string | null;
          plan_digest: string;
          rows: NonNullable<Json>;
          slack_team_id: string;
          status: string;
          undo: Json | null;
          undone_at: string | null;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          created_at?: string;
          file_name: string;
          id?: string;
          message_channel?: string | null;
          message_ts?: string | null;
          plan_digest: string;
          rows: NonNullable<Json>;
          slack_team_id: string;
          status: string;
          undo?: Json | null;
          undone_at?: string | null;
          uploaded_by?: string | null;
        };
        Update: {
          applied_at?: string | null;
          created_at?: string;
          file_name?: string;
          id?: string;
          message_channel?: string | null;
          message_ts?: string | null;
          plan_digest?: string;
          rows?: NonNullable<Json>;
          slack_team_id?: string;
          status?: string;
          undo?: Json | null;
          undone_at?: string | null;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'team_file_uploads_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'team_file_uploads_uploaded_by_fkey';
            columns: ['uploaded_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      teams: {
        Row: {
          approval_notification_recipients: string[] | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          hr_approvers: string[] | null;
          hr_approvers_rule: string;
          id: string;
          manager_approvers: string[] | null;
          manager_approvers_rule: string;
          name: string;
          rule_set_id: string | null;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
          vacation_policy_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          approval_notification_recipients?: string[] | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hr_approvers?: string[] | null;
          hr_approvers_rule?: string;
          id?: string;
          manager_approvers?: string[] | null;
          manager_approvers_rule?: string;
          name: string;
          rule_set_id?: string | null;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id?: string | null;
        };
        Update: {
          approval_notification_recipients?: string[] | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          hr_approvers?: string[] | null;
          hr_approvers_rule?: string;
          id?: string;
          manager_approvers?: string[] | null;
          manager_approvers_rule?: string;
          name?: string;
          rule_set_id?: string | null;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_policy_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'teams_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'teams_rule_set_id_fkey';
            columns: ['rule_set_id'];
            isOneToOne: false;
            referencedRelation: 'rule_sets';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'teams_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'teams_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'teams_vacation_policy_id_fkey';
            columns: ['vacation_policy_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_policies';
            referencedColumns: ['id'];
          },
        ];
      };
      time_entries: {
        Row: {
          billable: boolean;
          client_id: string | null;
          created_at: string;
          created_by: string;
          deleted_at: string | null;
          deleted_by: string | null;
          description: string | null;
          id: string;
          minutes: number;
          project_id: string;
          rejection_reason: string | null;
          slack_team_id: string;
          status: string;
          submitted_at: string | null;
          team_id: string | null;
          updated_at: string;
          updated_by: string;
          user_id: string;
          vacation_request_id: string | null;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          billable?: boolean;
          client_id?: string | null;
          created_at?: string;
          created_by: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          description?: string | null;
          id?: string;
          minutes: number;
          project_id: string;
          rejection_reason?: string | null;
          slack_team_id: string;
          status?: string;
          submitted_at?: string | null;
          team_id?: string | null;
          updated_at?: string;
          updated_by: string;
          user_id: string;
          vacation_request_id?: string | null;
          work_date: string;
        };
        Update: {
          billable?: boolean;
          client_id?: string | null;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          description?: string | null;
          id?: string;
          minutes?: number;
          project_id?: string;
          rejection_reason?: string | null;
          slack_team_id?: string;
          status?: string;
          submitted_at?: string | null;
          team_id?: string | null;
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
          vacation_request_id?: string | null;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'time_entries_client_id_fkey';
            columns: ['client_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_deleted_by_fkey';
            columns: ['deleted_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_team_id_fkey';
            columns: ['team_id'];
            isOneToOne: false;
            referencedRelation: 'teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_entries_vacation_request_id_fkey';
            columns: ['vacation_request_id'];
            isOneToOne: false;
            referencedRelation: 'vacation_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      time_off_projects: {
        Row: {
          project_id: string;
          slack_team_id: string;
          vacation_type: string;
        };
        ComputedFields: never;
        Insert: {
          project_id: string;
          slack_team_id: string;
          vacation_type: string;
        };
        Update: {
          project_id?: string;
          slack_team_id?: string;
          vacation_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'time_off_projects_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'time_off_projects_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
        ];
      };
      user_identities: {
        Row: {
          created_at: string;
          provider: string;
          slack_team_id: string;
          subject: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          provider: string;
          slack_team_id: string;
          subject: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          provider?: string;
          slack_team_id?: string;
          subject?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_identities_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_identities_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          carryover_days: number;
          contract_start_date: string | null;
          created_at: string;
          email: string;
          id: string;
          is_active: boolean;
          name: string;
          role: string;
          slack_id: string;
          slack_team_id: string;
          team_id: string | null;
          time_reminder: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          carryover_days?: number;
          contract_start_date?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          is_active?: boolean;
          name: string;
          role: string;
          slack_id: string;
          slack_team_id: string;
          team_id?: string | null;
          time_reminder?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          carryover_days?: number;
          contract_start_date?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          role?: string;
          slack_id?: string;
          slack_team_id?: string;
          team_id?: string | null;
          time_reminder?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'users_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'users_team_id_fkey';
            columns: ['team_id'];
            isOneToOne: false;
            referencedRelation: 'teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'users_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      vacation_policies: {
        Row: {
          accrual: string;
          bonus_days: number;
          carryover_days: number;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          slack_team_id: string;
          updated_at: string;
          updated_by: string | null;
          vacation_days: number;
          working_days: number;
        };
        ComputedFields: never;
        Insert: {
          accrual?: string;
          bonus_days?: number;
          carryover_days?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          slack_team_id: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_days?: number;
          working_days?: number;
        };
        Update: {
          accrual?: string;
          bonus_days?: number;
          carryover_days?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          slack_team_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          vacation_days?: number;
          working_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'vacation_policies_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_policies_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_policies_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      vacation_requests: {
        Row: {
          approved_by_hr: boolean;
          approved_by_manager: boolean;
          awaits_approvers: boolean;
          created_at: string;
          created_by: string;
          days: number;
          end_date: string;
          id: string;
          leave_file_upload_id: string | null;
          rejection_reason: string | null;
          slack_team_id: string;
          start_date: string;
          status: string;
          team_id: string | null;
          type: string;
          updated_at: string;
          updated_by: string | null;
          user_comment: string | null;
          user_id: string;
          working_days: number;
        };
        ComputedFields: never;
        Insert: {
          approved_by_hr?: boolean;
          approved_by_manager?: boolean;
          awaits_approvers?: boolean;
          created_at?: string;
          created_by: string;
          days: number;
          end_date: string;
          id?: string;
          leave_file_upload_id?: string | null;
          rejection_reason?: string | null;
          slack_team_id: string;
          start_date: string;
          status?: string;
          team_id?: string | null;
          type?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_comment?: string | null;
          user_id: string;
          working_days: number;
        };
        Update: {
          approved_by_hr?: boolean;
          approved_by_manager?: boolean;
          awaits_approvers?: boolean;
          created_at?: string;
          created_by?: string;
          days?: number;
          end_date?: string;
          id?: string;
          leave_file_upload_id?: string | null;
          rejection_reason?: string | null;
          slack_team_id?: string;
          start_date?: string;
          status?: string;
          team_id?: string | null;
          type?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_comment?: string | null;
          user_id?: string;
          working_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'vacation_requests_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_requests_leave_file_upload_id_fkey';
            columns: ['leave_file_upload_id'];
            isOneToOne: false;
            referencedRelation: 'leave_file_uploads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_requests_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_requests_team_id_fkey';
            columns: ['team_id'];
            isOneToOne: false;
            referencedRelation: 'teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_requests_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vacation_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      web_sessions: {
        Row: {
          created_at: string;
          expires_at: string;
          slack_team_id: string;
          token_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          slack_team_id: string;
          token_hash: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          slack_team_id?: string;
          token_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'web_sessions_slack_team_id_fkey';
            columns: ['slack_team_id'];
            isOneToOne: false;
            referencedRelation: 'slack_teams';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'web_sessions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_projects_list: {
        Args: {
          p_billable?: boolean;
          p_client_id?: string;
          p_include_archived?: boolean;
          p_limit?: number;
          p_offset?: number;
          p_project_id?: string;
          p_slack_team_id: string;
          p_status?: string;
        };
        Returns: {
          archived_at: string;
          billable: boolean;
          client_name: string;
          created_at: string;
          description: string;
          id: string;
          name: string;
          status: string;
          teams: string[];
          total_count: number;
          updated_at: string;
          users_count: number;
        }[];
      };
      get_time_entries_list: {
        Args: {
          p_billable?: boolean;
          p_client_id?: string;
          p_exclude_user_id?: string;
          p_from_work_date?: string;
          p_limit?: number;
          p_offset?: number;
          p_project_id?: string;
          p_slack_team_id: string;
          p_status?: string;
          p_team_id?: string;
          p_team_ids?: string[];
          p_to_work_date?: string;
          p_user_id?: string;
          p_work_date?: string;
        };
        Returns: {
          billable: boolean;
          client_name: string;
          created_at: string;
          description: string;
          id: string;
          minutes: number;
          project_id: string;
          project_name: string;
          rejection_reason: string;
          status: string;
          team_id: string;
          total_count: number;
          updated_at: string;
          user_id: string;
          user_name: string;
          work_date: string;
        }[];
      };
      get_user_projects: {
        Args: {
          p_include_archived?: boolean;
          p_slack_team_id: string;
          p_user_id: string;
        };
        Returns: {
          client_id: string;
          client_name: string;
          project_id: string;
          project_name: string;
        }[];
      };
    };
    Enums: {
      ProjectStatus: 'active' | 'completed' | 'on-hold';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      ProjectStatus: ['active', 'completed', 'on-hold'],
    },
  },
} as const;
