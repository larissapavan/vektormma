export interface FighterProfile {
  name: string
  /** The organization whose own files the profile comes from; absent for a UFC fighter. */
  data_origin?: string | null
  nickname: string | null
  age: number | null
  height_cm: number | null
  weight_lbs: number | null
  reach_cm: number | null
  wins: number | null
  losses: number | null
  draws: number | null
  total_fights: number | null
  win_rate: number | null
  sig_str_acc: number | null
  takedown_acc: number | null
  sig_strikes_landed_per_min: number | null
  sig_strikes_absorbed_per_min: number | null
  striking_defense: number | null
  takedown_avg_per_15min: number | null
  takedown_defense: number | null
  submission_avg_per_15min: number | null
  stance: string
  division: string | null
  belt: boolean
  is_active?: boolean
  ranking: string | null
  rank_signal: string | null
  image_url: string | null
  fighter_url: string | null
  hometown?: string | null
  country?: string | null
  country_code?: string | null
  ufc_status?: 'active' | 'former' | 'never'
  ufc_debut?: string | null
  ufc_last_fight?: string | null
  roster_url?: string | null
  badges?: string[]
  current_titles?: string[]
  former_titles?: string[]
  /** Divisions where the fighter has ever held the interim title. */
  interim_titles?: string[]
  nationalities?: { name: string; code: string | null }[]
  elo?: number | null
  peak_elo?: number | null
  elo_rank?: number | null
  next_fight?: UpcomingBout | null
  upcoming_fights?: UpcomingBout[]
  ufc_record?: RecordSummary | null
  complete_record?: RecordSummary | null
  organizations?: string[]
}

export type FighterPickerEntry = Pick<FighterProfile,
  'name' | 'nickname' | 'weight_lbs' | 'wins' | 'losses' | 'draws' | 'total_fights' | 'stance' |
  'division' | 'belt' | 'is_active' | 'ranking' | 'rank_signal' | 'image_url'>

export interface UpcomingBout {
  event_name: string
  event_date: string
  location?: string | null
  opponent: string
  weight_class?: string | null
  title_fight?: boolean
  interim_title?: boolean
  bmf_title?: boolean
  is_main_event?: boolean
  event_url?: string | null
}

/** When one source of the daily refresh last worked (days in UTC). */
export interface SourceRefresh {
  source: string
  last_success: string | null
  failing_since: string | null
}

export interface DataInfo {
  last_updated: string | null
  /** The newest fight with a result. */
  latest_fight_date?: string | null
  /** Empty or absent until a refresh has recorded its date. */
  refresh?: SourceRefresh[]
  fighters_count: number
  events_count: number
  fights_count: number
  sources: string[]
}

export interface UfcResults {
  fights: number
  wins: number
  losses: number
  /** Wins in a row, or losses in a row when negative. */
  streak: number
  elo: number
}

export interface MainFactor {
  feature: string
  impact: string
  explanation: string
  magnitude: number
  /** The model's name for it ("age_diff", "ufc_results"). Absent when the API cannot say what it read. */
  key?: string | null
  /** What the model read for each fighter; null when it had nothing and used a typical value. */
  value_a?: number | null
  value_b?: number | null
  sample_fights_a?: number | null
  sample_fights_b?: number | null
  results_a?: UfcResults | null
  results_b?: UfcResults | null
}

export interface PredictionResponse {
  premium_access?: boolean
  scheduled_rounds?: 3 | 5 | null
  predicted_winner: string
  probability: number
  fighter_a_probability: number
  fighter_b_probability: number
  message: string
  fighter_a_profile: FighterProfile
  fighter_b_profile: FighterProfile
  comparison_stats: {
    fighter_a_win_rate: number | null
    fighter_b_win_rate: number | null
    reach_difference: number | null
    age_difference: number | null
  }
  main_factors: MainFactor[]
  data_confidence?: DataConfidence | null
}

/** How much a prediction has to go on: fights on record, time since the last one, missing measurements. */
export interface DataConfidence {
  level: 'solid' | 'some_gaps' | 'thin'
  label: string
  reasons: string[]
}

/** What a UFC fighter did in another organization (the PFL or Bellator): the record there and every bout. */
export interface OtherOrganization {
  org_id: string
  short_name: string
  name: string
  /** The spelling that organization uses. */
  fighter_name: string
  org_record: string | null
  fights: FightRecord[]
}

export interface RecentEvaluation {
  /** The deployed model scored again on the newest fights, with each fighter's age and record as of the fight. */
  fights: number
  start: string
  end: string
  accuracy: number
  roc_auc: number
  log_loss: number
  brier?: number | null
  ece?: number | null
  confident_threshold?: number | null
  confident_fights?: number | null
  confident_hit_rate?: number | null
  /** What simple rules get right on the same fights. */
  baselines?: { label: string; accuracy: number; log_loss?: number | null }[]
  /** How often a pick was right at each confidence level, on the same fights. */
  calibration?: ConfidenceBand[]
  /** The same test, by kind of fight. */
  segments?: { label: string; fights: number; accuracy: number; average_confidence: number; log_loss?: number | null }[]
  /** How much worse the predictions get without each factor (extra log loss), the most needed first. */
  importance?: { label: string; extra_log_loss: number }[]
}

/** How good a set of settled picks was. */
export interface Scores {
  accuracy: number | null
  /** 95% interval of the hit rate. */
  accuracy_low?: number | null
  accuracy_high?: number | null
  average_confidence?: number | null
  /** Saying 50% every time scores 0.25; lower is better. */
  brier?: number | null
}

export interface ModelInfo {
  model_name: string
  feature_count: number
  metrics: Record<string, number>
  baseline_metrics: Record<string, Record<string, number>>
  features: string[]
  highlights: string[]
  limitations: string[]
  /** What to keep in mind about the metrics above (they could not be reproduced). */
  metrics_note?: string | null
  recent_evaluation?: RecentEvaluation | null
}

export interface HealthInfo {
  status: string
  model_loaded: boolean
  fighters_loaded: number
  fights_tracked: number
  latest_fight_date?: string | null
}

export interface FightResult {
  fighter_1: string
  fighter_2: string
  winner: string | null
  weight_class: string | null
  method: string | null
  method_detail: string | null
  round: number | null
  time: string | null
  fight_url: string | null
  referee?: string | null
  num_rounds?: number | null
  title_fight?: boolean | null
  /** The sport of the bout where the source says it (ONE): "MMA", "Muay Thai", "Kickboxing"... */
  discipline?: string | null
  result?: string | null
  result_details?: string | null
  bmf_title?: boolean
  interim_title?: boolean
  /** The part of the card: main card, prelims or early prelims; null when the source does not say. */
  card_segment?: 'main' | 'prelims' | 'early_prelims' | null
}

export interface EventSummary {
  name: string
  date: string | null
  starts_at?: string | null
  venue_time_zone?: string | null
  location: string | null
  fight_count: number
  fights: FightResult[]
  event_url: string | null
  /** The address of the event's page, /events/<slug>. */
  slug?: string | null
}

export interface RankingEntry {
  rank: number
  fighter: string
  rank_change: string | null
  win_rate: number | null
  last_fight: string | null
  athlete_url: string | null
}

export interface RankingCategory {
  category: string
  is_p4p: boolean
  entries: RankingEntry[]
}

export interface FightRecord {
  event_name: string
  date: string | null
  opponent: string
  result: 'win' | 'loss' | null
  weight_class: string | null
  method: string | null
  method_detail: string | null
  round: number | null
  time: string | null
  winner?: string | null
  location?: string | null
  fight_url?: string | null
  referee?: string | null
  num_rounds?: number | null
  title_fight?: boolean | null
  discipline?: string | null
  bmf_title?: boolean
  /** The interim belt was at stake (the interim champion won it or defended it). */
  interim_title?: boolean
  /** The fighter won the interim title fight. */
  interim_title_win?: boolean
  outcome?: string | null
  result_details?: string | null
  organization?: string | null
  is_ufc?: boolean
  notes?: string | null
  event?: string | null
}

export interface RecordSummary {
  total: number
  wins: number
  losses: number
  draws?: number
  nc?: number
  win_rate?: number
}

export interface CommonOpponent {
  opponent: string
  fighter_a_result: 'win' | 'loss' | null
  fighter_b_result: 'win' | 'loss' | null
}

export interface HeadToHeadResponse {
  fighter_a: string
  fighter_b: string
  fighter_a_wins: number
  fighter_b_wins: number
  no_contests: number
  meetings: FightRecord[]
  common_opponents: CommonOpponent[]
  network_path: string[]
  degrees_of_separation: number | null
}

export interface YearlyTrend {
  year: number
  fights: number
  wins: number
  losses: number
  win_rate: number | null
  finish_rate: number | null
  avg_win_time_seconds: number | null
  round_distribution: Record<string, number>
}

export interface TitleReign {
  division: string
  title_type: 'undisputed' | 'interim'
  champion: string
  fighter_url: string | null
  fighter_reign_index: number
  won_how: string | null
  opponent_beaten: string | null
  event: string | null
  location: string | null
  date_won: string | null
  days_held: number | null
  is_current: boolean
  defenses_count: number
  defenses_detail: string | null
  end_reason: string
  last_fight?: {
    event: string | null
    date: string | null
    opponent: string
    result: 'win' | 'loss' | null
    method: string | null
    round: number | null
    time: string | null
  } | null
}

export interface ChampionSummary {
  champion: string
  fighter_url: string | null
  divisions: string[]
  total_reigns: number
  total_defenses: number
  total_days_as_champion: number
  longest_reign_days: number
  is_current_champion: boolean
}

export interface TitleWin {
  division: string
  title_type: 'undisputed' | 'interim'
  opponent: string | null
  event: string | null
  date: string | null
  method: string | null
  round: number | null
  won_how: string | null
  defenses: number
  reigns_in_division: number
}

export interface TitleFight {
  source_url?: string | null
  date: string | null
  event: string | null
  division: string | null
  opponent: string
  result: 'win' | 'loss' | 'draw' | 'no_contest'
  role: 'won_title' | 'defense' | 'lost_title' | 'challenge' | 'other'
  label: string
  title_type: 'undisputed' | 'interim' | null
  method: string | null
  round: number | null
}

export interface RecordEntry {
  rank: number
  champion: string
  fighter_url: string | null
  division: string | null
  value: number
  detail: string | null
  title_wins?: TitleWin[] | null
  title_fights?: TitleFight[] | null
}

export interface RecordCategory {
  key: string
  label: string
  kind: 'positive' | 'negative'
  unit: string
  entries: RecordEntry[]
}

export interface ChampionsResponse {
  title_histories?: Record<string, TitleFight[]>
  current_champions: TitleReign[]
  /** Every reign of every belt, oldest first within each division. */
  reigns: TitleReign[]
  greatest_champions: ChampionSummary[]
  records: RecordCategory[]
}

export interface FighterPerformance {
  fighter: string
  total_fights: number
  wins: number
  losses: number
  method_breakdown: Record<string, number>
  round_distribution: Record<string, number>
  avg_win_time_seconds: number | null
  weight_class_history: string[]
  last_performances: FightRecord[]
  career_timeline: FightRecord[]
  yearly_trends: YearlyTrend[]
  next_fight?: UpcomingBout | null
  upcoming_fights?: UpcomingBout[]
  ufc_record?: RecordSummary | null
  complete_record?: RecordSummary | null
  organizations?: string[]
}

export interface RecordBookLeader {
  rank: number
  fighter: string
  value: string
  profile_name: string | null
  ufc_url: string | null
}

export interface RecordBookStat {
  key: string
  title: string
  note: string | null
  unit: string
  leaders: RecordBookLeader[]
}

export interface RecordBookCategory {
  name: string
  stats: RecordBookStat[]
}

export interface CancelledFighter {
  name: string
  profile_name: string | null
  image_url: string | null
  country_code: string | null
  /** The career record on file today, not the one at the time of the booking. */
  record: string | null
  ufc_status: 'active' | 'former' | 'never' | null
}

export type CancelledReason = 'injury' | 'missed_weight' | 'travel_restrictions' | 'event_cancelled' | 'other'

export interface CancelledFight {
  id: string
  fighter_1: CancelledFighter
  fighter_2: CancelledFighter
  weight_class: string
  title_fight: boolean
  rounds: number | null
  event_name: string
  event_date: string
  reason: CancelledReason
  withdrew: string | null
  /** How many times the same fight was booked and called off. */
  attempts: number
  source_url: string | null
  /** The model's pick, only when both fighters are still active. */
  model: { predicted_winner: string; probability: number; fighter_1_probability: number } | null
}

export interface CancelledFightsResponse {
  fights: CancelledFight[]
}

export interface GameOpponent {
  label: 'safe' | 'even' | 'risk' | 'champion' | 'rematch'
  name: string
  image_url: string | null
  country_code: string | null
  record: string
  age: number | null
  reach_cm: number | null
  stance: string | null
  ranking: string | null
  champion: boolean
  sig_str_acc: number | null
  takedown_acc: number | null
  win_probability: number
}

export interface MatchmakingResponse {
  player: { height_cm: number; reach_cm: number; sig_str_acc: number; takedown_acc: number }
  opponents: GameOpponent[]
}

export interface MatchmakingRequest {
  fighter: { striking: number; takedowns: number; reach: number; age: number; wins: number; losses: number; draws: number; stance: string }
  division: string
  title?: boolean
  exclude?: string[]
  names?: string[]
  seed?: number
  champion?: boolean
}

export interface RecordBookResponse {
  updated: string | null
  source_name: string
  source_url: string
  categories: RecordBookCategory[]
}

export interface Opponent {
  name: string
  fights: number
  last_date: string | null
}

export interface OpponentsResponse {
  fighter: string
  opponents: Opponent[]
}

export interface NewsItem {
  title: string
  summary: string | null
  url: string
  image_url: string | null
  published: string | null
  kind: 'story' | 'video'
}

export interface NewsResponse {
  source_name: string
  source_url: string
  items: NewsItem[]
}

export interface TrackedFight {
  event_name: string
  event_date: string
  fighter_1: string
  fighter_2: string
  predicted_winner: string
  confidence: number
  winner: string | null
  correct: boolean
}

export interface ConfidenceBand {
  label: string
  fights: number
  average_confidence: number
  accuracy: number
  /** 95% interval of the hit rate (live picks only). */
  accuracy_low?: number | null
  accuracy_high?: number | null
}

export interface ModelRecord extends Scores {
  model: 'current' | 'prefight' | 'prefight2' | string
  label: string
  since: string
  logged: number
  resolved: number
  /** Saved picks still without a result. */
  pending?: number
  correct: number
  /** This model's own picks by confidence. */
  bands?: ConfidenceBand[]
}

export interface TrackRecord extends Scores {
  tracking_since: string | null
  logged: number
  resolved: number
  correct: number
  /** Each card with a result, newest first. */
  events?: { name: string; date: string; fights: number; correct: number }[]
  /** Fights still to come. */
  pending: number
  /** The day of the fight has passed and its result is not in the data yet. */
  awaiting_result?: number
  /** Picks that count for neither side: the fight never took place, moved, or already had a saved pick. */
  voided?: number
  /** Picks saved by the first version of the model, before the two corners were averaged. */
  earlier_model_picks?: number
  earlier_model_note?: string | null
  /** Said once picks of a newer model sit in the log beside the earlier ones. */
  model_change_note?: string | null
  /** Each model's own record, only once more than one model has made picks. */
  models?: ModelRecord[]
  next_event: { name: string; date: string } | null
  bands: ConfidenceBand[]
  recent: TrackedFight[]
  biggest_misses: TrackedFight[]
}

/** What the model said about one past fight of a fighter. */
export interface FighterPick {
  date: string
  opponent: string
  /** The chance the model gave this fighter. */
  chance: number
  won: boolean
  correct: boolean
}

export interface ModelRecordSummary {
  fights: number
  correct: number
  /** 95% interval of the hit rate. */
  accuracy_low: number | null
  accuracy_high: number | null
  wins: number
  /** The sum of the chances the model gave. */
  expected_wins: number
}

export interface FighterRecord extends ModelRecordSummary {
  picks: FighterPick[]
}

/** The model on one fighter's fights: the back-test and the live picks, never added together. */
export interface FighterModelRecord {
  fighter: string
  start: string | null
  end: string | null
  backtest: FighterRecord | null
  live: FighterRecord | null
}

export interface SurpriseRow extends ModelRecordSummary {
  fighter: string
}

export interface Surprises {
  fighters: number
  min_fights: number
  start: string | null
  end: string | null
  underrated: SurpriseRow[]
  overrated: SurpriseRow[]
}

export interface UpcomingPick {
  event_name: string
  event_date: string | null
  fighter_1: string
  fighter_2: string
  predicted_winner: string
  probability: number
  fighter_1_probability: number
  title_fight?: boolean | null
  bmf_title?: boolean
  interim_title?: boolean
  /** Place on its card: 1 is the main event, 2 the co-main, then card order. Absent for organizations whose card order is unknown. */
  card_position?: number | null
  /** How much the pick has to go on. */
  data_level?: 'solid' | 'some_gaps' | 'thin' | null
}

/** Organizations served by the generic /orgs/{id} endpoints (everything except the UFC). */
export interface NextFight {
  event: string
  date: string | null
  opponent: string
}

/** What an organization prints for one fighter in one season, as it prints it: tallies are "landed/attempted" ("76/144"). */
export interface OrgSeasonStats {
  season: number
  max_punch_speed_mph?: string | null
  strikes?: string | null
  arm_strikes?: string | null
  leg_strikes?: string | null
  ground_strikes?: string | null
  takedowns?: string | null
  inner_zone_pct?: string | null
  outer_zone_pct?: string | null
}

export interface OrgFighter {
  name: string
  nickname: string | null
  is_active: boolean
  age: number | null
  height_cm: number | null
  weight_lbs: number | null
  reach_cm: number | null
  leg_reach_cm: number | null
  wins: number | null
  losses: number | null
  draws: number | null
  no_contests: number | null
  total_fights: number | null
  win_rate: number | null
  division: string | null
  belt: boolean
  /** "champion" or "interim" for a title holder. */
  title_status: string | null
  /** "#3 Bantamweight" or "Champion · Heavyweight". */
  ranking: string | null
  image_url: string | null
  profile_url: string | null
  hometown: string | null
  country: string | null
  country_code: string | null
  camp: string | null
  fighting_out_of: string | null
  circuit: string | null
  org_record: string | null
  /** The UFC profile of the same person, when they have fought in the UFC too. */
  ufc_name?: string | null
  season_stats?: OrgSeasonStats[]
  org_fights: number
  first_fight_date: string | null
  last_fight_date: string | null
  next_fight: NextFight | null
  sig_str_acc?: number | null
  sig_strikes_landed_per_min?: number | null
  sig_strikes_absorbed_per_min?: number | null
  striking_defense?: number | null
  takedown_avg_per_15min?: number | null
  takedown_acc?: number | null
  takedown_defense?: number | null
  submission_avg_per_15min?: number | null
  finish_rate?: number | null
  ko_rate?: number | null
  sub_rate?: number | null
  win_streak?: number | null
}

export interface OrgFightResult extends FightResult {
  /** "Semifinal", "Championship"... */
  stage?: string | null
}

export interface OrgEvent extends Omit<EventSummary, 'fights'> {
  slug: string | null
  circuit: string | null
  fights: OrgFightResult[]
}

export interface OrgRankingEntry extends RankingEntry {
  /** "champion", "interim" or null for a contender. */
  status: string | null
}

export interface OrgRankingCategory {
  category: string
  is_p4p: boolean
  entries: OrgRankingEntry[]
}

export interface GymSummary {
  slug: string
  name: string
  url: string | null
  /** Fighters FightHub lists for the gym. */
  fighters_count: number
  /** How many of them are in each organization's data here ({ ufc: 12, pfl: 3 }). */
  orgs: Record<string, number>
  champions: number
}

export interface GymFighter {
  name: string
  nickname: string | null
  division: string | null
  country_code: string | null
  record: string | null
  /** Organizations whose profile has this fighter, the one he is active in first. Empty when we have no profile. */
  orgs: string[]
  image_url: string | null
  belt: boolean
  is_active: boolean
}

export interface GymDetail extends GymSummary {
  fighters: GymFighter[]
}

export interface RoundRobinRow {
  fighter: string
  rank: number
  average_win_probability: number
  expected_wins: number
}

/** Every ranked fighter of a division against every other, by the model. */
export interface DivisionMatrix {
  category: string
  /** In ranking order; the rows and columns of `matrix`. */
  fighters: string[]
  /** matrix[i][j] is the chance that fighters[i] beats fighters[j]; null on the diagonal. */
  matrix: (number | null)[][]
  round_robin: RoundRobinRow[]
  skipped: string[]
}


export interface ResultPick {
  predicted_winner: string
  confidence: number
  /** null until the fight has a winner. */
  correct: boolean | null
  model?: string | null
  logged_at?: string | null
  snapshot?: {
    fighter_a: string
    fighter_b: string
    factors: MainFactor[]
    data_confidence?: DataConfidence | null
  } | null
}

export interface ResultFight {
  fighter_1: string
  fighter_2: string
  winner: string | null
  outcome: 'win' | 'draw' | 'no_contest' | 'pending'
  weight_class: string | null
  stage: string | null
  method: string | null
  method_detail: string | null
  round: number | null
  time: string | null
  title_fight: boolean | null
  bmf_title?: boolean
  discipline: string | null
  pick: ResultPick | null
  /** The part of the card: main card, prelims or early prelims; null when the source does not say. */
  card_segment?: 'main' | 'prelims' | 'early_prelims' | null
}

export interface ResultEvent {
  org_id: string
  org_name: string
  name: string
  date: string
  location: string | null
  starts_at?: string | null
  venue_time_zone?: string | null
  fights: ResultFight[]
  decided: number
  total: number
  /** The address of the event's page (UFC events only). */
  slug?: string | null
}

export interface EventLink {
  slug: string
  name: string
  date: string | null
}

/** One UFC event on its own page: the card, official results and the model's saved picks. */
export interface EventPage {
  broadcast_br?: string | null
  slug: string
  org_id: string
  org_name: string
  name: string
  date: string | null
  starts_at?: string | null
  venue_time_zone?: string | null
  location: string | null
  source_url?: string | null
  status: 'upcoming' | 'in_progress' | 'past'
  fights: ResultFight[]
  decided: number
  total: number
  picks_resolved: number
  picks_correct: number
  previous: EventLink | null
  next: EventLink | null
}

export interface RecentResults {
  since: string
  until: string
  events: ResultEvent[]
  picks_resolved: number
  picks_correct: number
}

export interface CardForecast {
  winner: string
  probability: number
}

export interface FollowedCardFight {
  fighter_1: string
  fighter_2: string
  prediction: CardForecast | null
  current_prediction: CardForecast | null
  winner: string | null
  outcome: ResultFight['outcome'] | null
  change: 'added' | 'removed' | 'cancelled' | 'prediction' | null
  reason: string | null
  replaces: { fighter_1: string; fighter_2: string } | null
}

export interface CardFollowStatus {
  premium: boolean
  review: { saved_at: string; fights: FollowedCardFight[] } | null
}

export interface FollowedCard extends EventLink {
  status: EventPage['status'] | null
  changes: number | null
}

export interface MmaLibraryItem {
  kind: 'fighter' | 'event'
  org: string
  id: string
  name: string
  path: string
  date: string | null
}

export interface MmaAgendaEvent extends Omit<MmaLibraryItem, 'kind'> {
  promotion_label?: string
  location: string
  country: string | null
  source_url: string | null
  upcoming: boolean
  fight_count: number
  fighters?: string[]
  starts_at?: string | null
  venue_time_zone?: string | null
  broadcast_url?: string | null
  matching_bouts?: (Pick<ResultFight, 'fighter_1' | 'fighter_2' | 'winner' | 'outcome' | 'discipline'> & { matching: string[] })[]
}

export interface MmaFavoriteAlert {
  kind: 'result' | 'removed' | 'rescheduled' | 'card_changed' | 'announced' | 'fight_added' | 'fight_removed' | 'opponent_changed'
  event: { name: string; path: string; date: string | null }
}

export interface ResearchFighter {
  org: string
  name: string
}

export interface MmaResearchRequest {
  first: ResearchFighter
  second: ResearchFighter
  first_start: string | null
  first_end: string | null
  second_start: string | null
  second_end: string | null
  division: string
  method: string
}

export interface MmaResearchResult {
  wins: number
  losses: number
  draws: number
  no_contests: number
  fights: { date: string; opponent: string; event_name: string; division: string | null; method: string | null; result: string }[]
}
