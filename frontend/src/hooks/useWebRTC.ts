import { useEffect, useRef, useState, useCallback } from 'react'

const WS_BASE = 'ws://localhost:8000/ws'

export interface EditMessage {
  field: 'name' | 'price'
  value: string
}

interface UseWebRTCOptions {
  roomId: string
  onRemoteEdit: (edit: EditMessage) => void
}

interface UseWebRTCReturn {
  peerCount: number
  sendEdit: (edit: EditMessage) => void
}

export function useWebRTC({ roomId, onRemoteEdit }: UseWebRTCOptions): UseWebRTCReturn {
  const [peerCount, setPeerCount] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const channelRef = useRef<RTCDataChannel | null>(null)
  const onRemoteEditRef = useRef(onRemoteEdit)
  onRemoteEditRef.current = onRemoteEdit

  const sendEdit = useCallback((edit: EditMessage) => {
    const ch = channelRef.current
    if (ch && ch.readyState === 'open') {
      ch.send(JSON.stringify({ type: 'edit', ...edit }))
    }
  }, [])

  useEffect(() => {
    let active = true // guard against stale effect after StrictMode cleanup

    const ws = new WebSocket(`${WS_BASE}/${roomId}`)
    wsRef.current = ws

    function closePeer() {
      channelRef.current?.close()
      pcRef.current?.close()
      channelRef.current = null
      pcRef.current = null
    }

    function createPeerConnection(): RTCPeerConnection {
      closePeer() // close any existing connection first
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      })
      pcRef.current = pc

      pc.onicecandidate = (e) => {
        if (e.candidate && active) {
          ws.send(JSON.stringify({ type: 'ice-candidate', candidate: e.candidate }))
        }
      }

      pc.ondatachannel = (e) => {
        attachChannelHandlers(e.channel)
      }

      return pc
    }

    function attachChannelHandlers(ch: RTCDataChannel) {
      channelRef.current = ch
      ch.onmessage = (e) => {
        if (!active) return
        try {
          const msg = JSON.parse(e.data)
          if (msg.type === 'edit') {
            onRemoteEditRef.current({ field: msg.field, value: msg.value })
          }
        } catch {
          // ignore malformed messages
        }
      }
    }

    ws.onmessage = async (event) => {
      if (!active) return
      const msg = JSON.parse(event.data)

      if (msg.type === 'presence') {
        setPeerCount(msg.count - 1)
        return
      }

      if (msg.type === 'peer-joined') {
        // We are the older peer — initiate the connection
        const pc = createPeerConnection()
        const ch = pc.createDataChannel('edits')
        attachChannelHandlers(ch)

        const offer = await pc.createOffer()
        if (!active) return
        await pc.setLocalDescription(offer)
        ws.send(JSON.stringify({ type: 'offer', sdp: pc.localDescription }))
        return
      }

      if (msg.type === 'offer') {
        // Only handle an offer if we're in a clean state
        const existing = pcRef.current
        if (existing && existing.signalingState !== 'stable') {
          // Already processing something; ignore duplicate offer
          return
        }
        const pc = createPeerConnection()
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
        if (!active) return
        const answer = await pc.createAnswer()
        if (!active) return
        await pc.setLocalDescription(answer)
        ws.send(JSON.stringify({ type: 'answer', sdp: pc.localDescription }))
        return
      }

      if (msg.type === 'answer') {
        const pc = pcRef.current
        // Only the offerer should process the answer, and only in have-local-offer state
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
        }
        return
      }

      if (msg.type === 'ice-candidate') {
        const pc = pcRef.current
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate))
          } catch {
            // ignore
          }
        }
        return
      }
    }

    return () => {
      active = false
      closePeer()
      ws.close()
      wsRef.current = null
    }
  }, [roomId])

  return { peerCount, sendEdit }
}
