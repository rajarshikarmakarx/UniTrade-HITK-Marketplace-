import type { ListingCondition } from '../types/domain';

export function formatInr(amount: number): string {
  return '₹' + amount.toLocaleString('en-IN');
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatShortRelative(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) {
    return new Date(isoDate).toLocaleDateString('en-US', { weekday: 'short' });
  }
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatClockTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  return new Date(isoDate).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function conditionLabel(condition: ListingCondition): string {
  switch (condition) {
    case 'new':
      return 'New';
    case 'like_new':
      return 'Like new';
    case 'good':
      return 'Good';
    case 'fair':
      return 'Fair';
  }
}

export function conditionToneClass(condition: ListingCondition): string {
  if (condition === 'new' || condition === 'like_new') {
    return 'bg-sage text-sage-text';
  }
  return 'bg-sage text-sage-text';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
