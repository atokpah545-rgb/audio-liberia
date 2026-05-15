export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          handle: string;
          display_name: string;
          avatar_url: string | null;
          bio: string | null;
          country: string;
          is_artist: boolean;
          is_verified: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      artists: {
        Row: {
          id: string;
          profile_id: string;
          stage_name: string;
          cover_url: string | null;
          monthly_listeners: number;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['artists']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['artists']['Insert']>;
      };
      albums: {
        Row: {
          id: string;
          artist_id: string;
          title: string;
          cover_url: string | null;
          kind: 'album' | 'ep' | 'single';
          released_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['albums']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['albums']['Insert']>;
      };
      tracks: {
        Row: {
          id: string;
          album_id: string | null;
          artist_id: string;
          title: string;
          audio_url: string;
          waveform_peaks: number[] | null;
          duration_seconds: number;
          genre: string | null;
          language: string | null;
          explicit: boolean;
          allow_download: boolean;
          allow_remix: boolean;
          status: 'draft' | 'processing' | 'published' | 'removed';
          released_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['tracks']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['tracks']['Insert']>;
      };
      royalty_splits: {
        Row: {
          track_id: string;
          payee_profile_id: string | null;
          payee_name: string;
          percent: number;
        };
        Insert: Database['public']['Tables']['royalty_splits']['Row'];
        Update: Partial<Database['public']['Tables']['royalty_splits']['Row']>;
      };
      playlists: {
        Row: {
          id: string;
          owner_id: string;
          title: string;
          cover_url: string | null;
          is_public: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['playlists']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['playlists']['Insert']>;
      };
      playlist_tracks: {
        Row: {
          playlist_id: string;
          track_id: string;
          position: number;
          added_at: string;
        };
        Insert: Omit<Database['public']['Tables']['playlist_tracks']['Row'], 'added_at'> & {
          added_at?: string;
        };
        Update: Partial<Database['public']['Tables']['playlist_tracks']['Insert']>;
      };
      follows: {
        Row: {
          follower_id: string;
          artist_id: string;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['follows']['Row'], 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['follows']['Insert']>;
      };
      likes: {
        Row: {
          profile_id: string;
          track_id: string;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['likes']['Row'], 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['likes']['Insert']>;
      };
      plays: {
        Row: {
          id: number;
          profile_id: string | null;
          track_id: string | null;
          duration_ms: number | null;
          country: string | null;
          played_at: string;
        };
        Insert: Omit<Database['public']['Tables']['plays']['Row'], 'id' | 'played_at'> & {
          played_at?: string;
        };
        Update: Partial<Database['public']['Tables']['plays']['Insert']>;
      };
      earnings: {
        Row: {
          id: number;
          artist_id: string | null;
          track_id: string | null;
          amount_lrd: number;
          source: string;
          period_start: string | null;
          period_end: string | null;
          paid: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['earnings']['Row'], 'id' | 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['earnings']['Insert']>;
      };
      withdrawals: {
        Row: {
          id: number;
          artist_id: string | null;
          amount_lrd: number | null;
          method: 'mtn_momo' | 'orange_money' | 'bank' | null;
          destination: string;
          status: 'pending' | 'paid' | 'failed';
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['withdrawals']['Row'], 'id' | 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['withdrawals']['Insert']>;
      };
    };
    Views: {};
    Functions: {};
    Enums: {};
  };
}
