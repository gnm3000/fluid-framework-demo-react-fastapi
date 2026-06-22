import type { PeerPresence } from '../hooks/useFluidProduct'

interface FieldBadgeProps {
  peer: PeerPresence
}

export function FieldBadge({ peer }: FieldBadgeProps) {
  return (
    <span
      style={{ color: peer.color }}
      className="text-[11px] font-medium flex items-center gap-1"
    >
      <span
        style={{ background: peer.color }}
        className="w-1.5 h-1.5 rounded-full inline-block"
      />
      {peer.name} is editing
    </span>
  )
}
