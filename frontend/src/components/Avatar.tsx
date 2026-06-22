interface AvatarProps {
  color: string
  name: string
  size?: number
}

export function Avatar({ color, name, size = 28 }: AvatarProps) {
  const initials = name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div
      title={name}
      style={{
        width: size, height: size,
        background: `${color}22`,
        border: `2px solid ${color}`,
        borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: size * 0.36, fontWeight: 700, color,
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  )
}
