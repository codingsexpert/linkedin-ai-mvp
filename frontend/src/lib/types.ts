export interface UserSummary {
  id: string;
  name: string;
  handle: string;
  headline: string;
  company: string;
  location: string;
  verified_builder: boolean;
  avatar_url?: string;
  last_active_at?: string | null;
}

export interface UserExperience {
  title: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface UserEducation {
  degree: string;
  institution: string;
  year: string;
}

export interface UserProject {
  name: string;
  summary: string;
  tech: string[];
}

export interface UserCertification {
  title: string;
  issuer: string;
  issue_date: string;
  credential_id?: string;
  credential_url?: string;
}

export interface User extends UserSummary {
  bio: string;
  role_type: string;
  experience_level: string;
  years_experience: number;
  open_to_work: boolean;
  skills: string[];
  experience: UserExperience[];
  education: UserEducation[];
  projects: UserProject[];
  certifications?: UserCertification[];
  github_url: string;
  cover_url?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  recipient_id: string;
  actor_id: string;
  actor_name: string;
  actor_avatar_url: string;
  kind: "like" | "comment" | "repost" | "connection_request" | "connection_accepted" | "message" | string;
  entity_id: string;
  title: string;
  body: string;
  href: string;
  is_read: boolean;
  created_at: string;
}

export type ReactionType = "like" | "celebrate" | "support" | "love" | "insightful" | "funny";

export interface KnownReactor {
  user_id: string;
  name: string;
  avatar_url?: string;
  reaction_type: ReactionType | string;
}

export interface PostReactionItem {
  user_id: string;
  name: string;
  headline: string;
  avatar_url: string;
  reaction_type: ReactionType | string;
  created_at: string;
}

export interface Post {
  id: string;
  author_id: string;
  content: string;
  image_url?: string;
  tags: string[];
  likes_count: number;
  shares_count: number;
  moderation_status: string;
  moderation_flags: string[];
  created_at: string;
  author: UserSummary | null;
  comments_count: number;
  liked_by_me?: boolean;
  my_reaction?: ReactionType | string | null;
  reaction_counts?: Record<string, number>;
  known_reactor?: KnownReactor | null;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author_id: string;
  parent_id?: string | null;
  content: string;
  created_at: string;
  author: UserSummary | null;
  is_post_author?: boolean;
  likes_count?: number;
  replies_count?: number;
  my_reaction?: ReactionType | string | null;
  reaction_counts?: Record<string, number>;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  is_remote: boolean;
  employment_type: string;
  experience_level: string;
  salary_range: string;
  required_skills: string[];
  preferred_skills: string[];
  description: string;
  poster_id: string | null;
  trust_score: number;
  created_at: string;
}

export interface JobMatch {
  user_id: string;
  job_id: string;
  job_title: string;
  company: string;
  match_percentage: number;
  skill_coverage: number;
  semantic_similarity: number;
  experience_fit: number;
  matched_required_skills: string[];
  missing_required_skills: string[];
  matched_preferred_skills: string[];
  trust_score: number;
  trust_warning: string | null;
  explanation: string;
}

export interface SearchScoreBreakdown {
  bm25_score: number;
  vector_score: number;
  rrf_score: number;
  rerank_score: number;
  bm25_rank: number | null;
  vector_rank: number | null;
  term_coverage: number;
  matched_terms: string[];
  matched_skills: string[];
}

export type VerticalEntityType =
  | "user"
  | "post"
  | "job"
  | "company"
  | "group"
  | "course"
  | "product"
  | "school"
  | "event"
  | "service";

export interface SearchResultItem {
  doc_id: string;
  entity_type: VerticalEntityType;
  title: string;
  subtitle: string;
  snippet: string;
  skills: string[];
  metadata: Record<string, unknown>;
  scores: SearchScoreBreakdown;
}

export interface SearchSuggestionItem {
  doc_id: string;
  entity_type: VerticalEntityType;
  title: string;
  subtitle: string;
  degree: string;
  verified_builder: boolean;
  score: number;
  href: string;
}

export interface SearchSuggestResponse {
  query: string;
  latency_ms: number;
  suggestions: SearchSuggestionItem[];
}

export interface SearchResponse {
  query: string;
  mode: "hybrid" | "bm25" | "vector";
  rrf_k: number;
  detected_intent?: string;
  facet_counts?: Record<string, number>;
  total_results: number;
  latency_ms: number;
  results: SearchResultItem[];
}

export interface Citation {
  citation_id: string;
  doc_id: string;
  entity_type: string;
  title: string;
  subtitle: string;
  snippet: string;
  rerank_score: number;
}

export interface RAGResponse {
  answer: string;
  citations: Citation[];
  grounded: boolean;
  refused: boolean;
  verification_passed: boolean;
  faithfulness_score: number;
  invalid_citations: string[];
  unsupported_claims: string[];
  cache_hit: boolean;
  guardrail_flags: string[];
  model_tier: string;
  model_name: string;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  total_latency_ms: number;
  trace_id: string;
  spans: Record<string, unknown>[];
}

export interface WarmIntroPath {
  source_id: string;
  target_id: string;
  connected: boolean;
  hops: number;
  path: UserSummary[];
}

export interface RoadmapMilestone {
  week: number;
  focus: string;
  tasks: string[];
  deliverable: string;
}

export interface AgentTraceEvent {
  node: string;
  status: string;
  latency_ms: number;
  summary: string;
  attempt: number;
  details: Record<string, unknown>;
}

export interface CopilotResponse {
  trace_id: string;
  user_id: string;
  job_id: string;
  goal: string;
  blocked: boolean;
  refusal_reason: string | null;
  match_percentage: number;
  matched_required_skills: string[];
  missing_required_skills: string[];
  trust_warning: string | null;
  warm_intro_path: string[];
  similar_jobs: string[];
  roadmap: RoadmapMilestone[];
  outreach_draft: string;
  verification_passed: boolean;
  faithfulness_score: number;
  unsupported_claims: string[];
  retries_used: number;
  guardrail_flags: string[];
  model_tier: string;
  model_name: string;
  total_latency_ms: number;
  trace_events: AgentTraceEvent[];
}

export interface ComposePostResponse {
  draft: string;
  tone: string;
  hashtags: string[];
  read_time_seconds: number;
  pii_redacted: string[];
  guardrail_flags: string[];
  model_tier: string;
  trace_id: string;
}

export interface ThreadSummaryResponse {
  post_id: string;
  comment_count: number;
  topics: string[];
  takeaways: string[];
  open_questions: string[];
  smart_replies: string[];
  trace_id: string;
}

export interface ResumeParseResponse {
  detected_name: string;
  suggested_headline: string;
  summary: string;
  skills: string[];
  experience_level: string;
  years_experience: number;
  highlights: string[];
  improvement_suggestions: string[];
  pii_redacted: string[];
  guardrail_flags: string[];
  trace_id: string;
  model_tier: string;
}

export interface RecruiterSearchResponse {
  original_query: string;
  parsed_filters: {
    experience_level: string | null;
    location: string | null;
    open_to_work: boolean | null;
    role_type: string | null;
    skills: string[];
    semantic_query: string;
  };
  total_matches: number;
  candidates: {
    user_id: string;
    name: string;
    headline: string;
    location: string;
    experience_level: string;
    open_to_work: boolean;
    skills: string[];
    matched_skills: string[];
    rerank_score: number;
  }[];
  trace_id: string;
  latency_ms: number;
}

export interface TraceRecord {
  id: string;
  request_id?: string;
  endpoint: string;
  model_tier: string;
  model_name: string;
  cache_hit: boolean;
  guardrail_flagged: boolean;
  verification_passed: boolean;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  total_latency_ms: number;
  spans: Record<string, unknown>[];
  created_at: string;
}

export interface MetricsSummary {
  total_requests: number;
  cache_hit_rate: number;
  guardrail_flag_rate: number;
  verification_pass_rate: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_estimated_cost_usd: number;
  requests_by_tier: Record<string, number>;
  requests_by_endpoint: Record<string, number>;
  feedback: { thumbs_up: number; thumbs_down: number };
  semantic_cache: {
    size: number;
    max_size: number;
    threshold: number;
    hits: number;
    misses: number;
    hit_rate: number;
    estimated_latency_saved_ms: number;
    estimated_cost_saved_usd: number;
  };
  index_manager?: {
    index_version: number;
    doc_count: number;
    dirty: boolean;
    build_count: number;
    index_cache_hits: number;
    embeddings_loaded_from_db: number;
    embeddings_computed: number;
    last_build_ms: number;
    embedding_dim: number;
  };
  circuit_breakers?: Record<
    string,
    {
      state: string;
      consecutive_failures: number;
      total_failures: number;
      total_successes: number;
      short_circuited_requests: number;
    }
  >;
  prompt_versions?: Record<string, string>;
}
