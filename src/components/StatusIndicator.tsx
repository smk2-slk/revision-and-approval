import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileEdit,
  AlertCircle,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { ElementStatus, STATUS_META } from '../types/smk2';

interface StatusTextProps {
  status: ElementStatus;
  compact?: boolean;
}

const STATUS_ICONS: Record<ElementStatus, React.ElementType> = {
  [ElementStatus.DRAFT_ATTACHMENT]: FileEdit,
  [ElementStatus.PENDING_PJK2_REVIEW]: Clock,
  [ElementStatus.REVISION_REQUIRED_PJK2]: AlertCircle,
  [ElementStatus.PENDING_PH_REVIEW]: ShieldCheck,
  [ElementStatus.REVISION_REQUIRED_PH]: AlertCircle,
  [ElementStatus.APPROVED_FINAL]: Lock,
};

/**
 * Zero-pill typographic status indicator with explicit icon + Indonesian text label.
 */
export const StatusText: React.FC<StatusTextProps> = ({ status, compact = false }) => {
  const meta = STATUS_META[status];
  const Icon = status === ElementStatus.APPROVED_FINAL ? CheckCircle2 : STATUS_ICONS[status];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textColor}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
};
