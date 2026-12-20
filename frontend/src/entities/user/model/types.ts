export type UnitPreference = 'kg' | 'lb';

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  avatar_url?: string;
  auth_provider?: 'google' | 'dev' | string;
  unit_preference: UnitPreference;
  height_cm?: number;
  weight_kg?: number;
  age?: number;
  target_weight_kg?: number;
  target_calories?: number;
  calorie_target?: number;
  target_protein_g?: number;
  protein_target_g?: number;
  target_carbs_g?: number;
  carbs_target_g?: number;
  target_fat_g?: number;
  fat_target_g?: number;
  water_goal_ml?: number;
  diet_goal?: 'cut' | 'maintain' | 'bulk';
  gender?: 'male' | 'female';
  birth_year?: number;
  activity_level?: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  expires_in: number;
  user: UserProfile;
}
