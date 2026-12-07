import {
  AlertCircle, AlertOctagon, AlertTriangle, Award, Ban, Bell, BellOff, Bookmark, Calendar, Camera, CheckCircle,
  Clock, Coins, CreditCard, Crown, Dice5, DollarSign, ExternalLink, Eye, EyeOff, File, FileText, Film, Filter,
  Flag, FolderOpen, Gamepad2, Gift, Heart, HelpCircle, Image, Info, Key, Link, Link2Off, Lock, MapPin, Megaphone,
  MessageSquare, MessageSquareOff, Mic, MicOff, Paperclip, Scissors, Search, Settings, Shield, ShieldAlert,
  ShieldCheck, ShoppingCart, Skull, Sparkles, Star, Swords, Target, ThumbsDown, ThumbsUp, Trophy, Unlock, User,
  UserCheck, UserMinus, UserPlus, Users, UserX, Video, Volume2, VolumeX, XCircle, Zap,
  type LucideIcon,
} from 'lucide-react';

/**
 * 규칙 공지 에디터에서 선택 가능한 lucide-react 아이콘 큐레이션 (이름 → 컴포넌트).
 * 전체 lucide 는 수천 개라 공지/규칙 맥락에 자주 쓰이는 것만 추렸다.
 * 사용 시 저장 문자열 형식: `"lucide:Shield"`
 *
 * 이름으로 import 하는 이유: `import * as` 로 이름 조회를 하면 아이콘 전체(약 1,600개, 800KB 이상)가
 * 메인 번들에 들어갔다. 여기 없는 이름은 `RuleIcon` 이 "?" 로 표시한다 —
 * 2026-12-07 기준 저장된 규칙 노트의 아이콘 10종은 모두 이 목록 안에 있다 (PLAN_refactoring_2026-12 §6).
 * 아이콘을 추가할 때는 위 import 와 아래 표에 함께 넣는다. 표의 순서가 선택 창의 표시 순서다.
 */
export const LUCIDE_ICONS = {
  // 경고 / 금지 / 안내
  Shield, ShieldAlert, ShieldCheck, AlertTriangle, AlertCircle, AlertOctagon,
  Ban, XCircle, CheckCircle, Info, HelpCircle,
  // 사용자 / 권한
  Users, User, UserX, UserCheck, UserPlus, UserMinus,
  // 보안 / 공개 범위
  Lock, Unlock, Eye, EyeOff, Key,
  // 커뮤니케이션
  MessageSquare, MessageSquareOff, Megaphone, Bell, BellOff, Flag,
  // 미디어
  Image, Camera, Video, Film, Mic, MicOff, Volume2, VolumeX,
  // 링크 / 파일
  Link, Link2Off, ExternalLink, FileText, File, FolderOpen, Paperclip,
  // 거래 / 상업
  DollarSign, Coins, CreditCard, ShoppingCart, Gift,
  // 평가
  Heart, Star, Award, ThumbsUp, ThumbsDown, Sparkles,
  // 일정 / 장소
  Calendar, Clock, MapPin, Bookmark,
  // 게임 / 블아 관련
  Gamepad2, Dice5, Swords, Target, Trophy, Crown, Zap,
  // 기타
  Skull, Scissors, Settings, Search, Filter,
} satisfies Record<string, LucideIcon>;

export type CuratedLucideIcon = keyof typeof LUCIDE_ICONS;

/** 선택 창 표시 순서 = 위 표의 순서 */
export const CURATED_LUCIDE_ICONS = Object.keys(LUCIDE_ICONS) as CuratedLucideIcon[];

/** 저장된 이름 → 아이콘. 목록에 없으면 undefined (`constructor` 같은 객체 기본 속성도 걸러낸다) */
export function lucideIconByName(name: string): LucideIcon | undefined {
  return Object.prototype.hasOwnProperty.call(LUCIDE_ICONS, name)
    ? LUCIDE_ICONS[name as CuratedLucideIcon]
    : undefined;
}
