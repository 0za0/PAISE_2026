/** Visual identity per game entity. UI-only: kept out of the balancing config. */
import {
  Bot,
  Brush,
  CodeXml,
  Coffee,
  Flame,
  Glasses,
  Keyboard,
  Laptop,
  Moon,
  Sparkles,
  Terminal,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { AchievementId, GeneratorId, UpgradeId } from '../game/types';

export const GENERATOR_STYLE: Record<GeneratorId, { icon: LucideIcon; color: string }> = {
  intern: { icon: Coffee, color: '#2dd4bf' },
  junior: { icon: Laptop, color: '#60a5fa' },
  senior: { icon: Glasses, color: '#a78bfa' },
  copilot: { icon: Sparkles, color: '#f472b6' },
  agent: { icon: Bot, color: '#fb923c' },
};

export const UPGRADE_ICON: Record<UpgradeId, LucideIcon> = {
  keyboard: Keyboard,
  vim: Terminal,
  darkmode: Moon,
};

export const ACHIEVEMENT_ICON: Record<AchievementId, LucideIcon> = {
  'hello-world': CodeXml,
  'works-on-my-machine': Laptop,
  '10x-engineer': Zap,
  'spaghetti-code': Flame,
  'clean-coder': Brush,
};

/** Colours for debt levels: none, Code Smells, Spaghetti Code, Big Ball of Mud. */
export const DEBT_LEVEL_COLORS = ['#4ade80', '#facc15', '#fb923c', '#f87171'] as const;

/** Sets the `--c` accent custom property used by per-item styles. */
export const accent = (color: string) => ({ '--c': color }) as CSSProperties;
