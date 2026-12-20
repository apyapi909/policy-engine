import { useCallback, useEffect, useRef, useState } from 'react'
import { useSafeAppsSDK } from '@safe-global/safe-apps-react-sdk'
import { ethers } from 'ethers'
import './App.css'

type BarcodeResult = { rawValue: string }
type BarcodeDetectorInstance = {
  detect: (video: HTMLVideoElement) => Promise<BarcodeResult[]>
}
type BarcodeDetectorConstructor = new (options: {
  formats: string[]
}) => BarcodeDetectorInstance

type TransferDraft = {
  recipient: string
  amount: string
  value: bigint
}

const NATIVE_CURRENCIES: Record<number, string> = {
  1: 'ETH',
  10: 'ETH',
  56: 'BNB',
  100: 'xDAI',
  137: 'POL',
  8453: 'ETH',
  42161: 'ETH',
  11155111: 'ETH',
  84532: 'ETH',
}

function parseQrRecipient(value: string, chainId?: number): string {
  const payload = value.trim()
  let address = payload

  if (/^ethereum:/i.test(payload)) {
    const match = payload.match(
      /^ethereum:(0x[a-fA-F0-9]{40})(?:@(\d+))?(?:\?.*)?$/i
    )
    if (!match) {
      throw new Error('QR นี้ไม่ใช่ที่อยู่ Ethereum ที่รองรับ')
    }
    if (match[2] && chainId && Number(match[2]) !== chainId) {
      throw new Error('QR นี้ระบุเครือข่ายไม่ตรงกับ Safe ที่เชื่อมต่อ')
    }
    address = match[1]
  }

  if (!ethers.isAddress(address)) {
    throw new Error('ไม่พบที่อยู่กระเป๋าที่ถูกต้องใน QR')
  }

  return ethers.getAddress(address)
}

function App() {
  const { safe, sdk, connected } = useSafeAppsSDK()
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerError, setScannerError] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [draft, setDraft] = useState<TransferDraft | null>(null)
  const [sending, setSending] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const chainId = safe?.chainId ? Number(safe.chainId) : undefined
  const currency = chainId
    ? (NATIVE_CURRENCIES[chainId] ?? 'เหรียญหลัก')
    : 'เหรียญหลัก'

  const acceptQr = useCallback(
    (value: string) => {
      try {
        setRecipient(parseQrRecipient(value, chainId))
        setScannerOpen(false)
        setScannerError('')
        setErrorMessage('')
      } catch (error) {
        setScannerError(
          error instanceof Error ? error.message : 'อ่าน QR ไม่สำเร็จ'
        )
      }
    },
    [chainId]
  )

  useEffect(() => {
    if (!scannerOpen) return

    let active = true
    let animationFrame = 0
    let stream: MediaStream | undefined
    const Detector = (
      window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector

    const stopScanner = () => {
      active = false
      window.cancelAnimationFrame(animationFrame)
      stream?.getTracks().forEach(track => track.stop())
    }

    const scan = async (detector: BarcodeDetectorInstance) => {
      if (!active || !videoRef.current) return
      try {
        const [result] = await detector.detect(videoRef.current)
        if (result?.rawValue) {
          acceptQr(result.rawValue)
          return
        }
      } catch {
        if (active) setScannerError('อ่านภาพจากกล้องไม่สำเร็จ ลองอีกครั้ง')
      }
      if (active)
        animationFrame = window.requestAnimationFrame(() => scan(detector))
    }

    const startScanner = async () => {
      if (!Detector) {
        setScannerError(
          'เบราว์เซอร์นี้ยังไม่รองรับการสแกน QR ด้วยกล้อง กรุณากรอกที่อยู่กระเป๋าด้วยตนเอง'
        )
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (!active || !videoRef.current) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        scan(new Detector({ formats: ['qr_code'] }))
      } catch {
        if (active) {
          setScannerError(
            'เปิดกล้องไม่ได้ กรุณาอนุญาตการใช้กล้องหรือกรอกที่อยู่กระเป๋าด้วยตนเอง'
          )
        }
      }
    }

    void startScanner()
    return stopScanner
  }, [acceptQr, scannerOpen])

  const createDraft = () => {
    setErrorMessage('')
    setSuccessMessage('')
    try {
      if (!connected || !safe?.safeAddress) {
        throw new Error('กรุณาเปิดแอปนี้จาก Safe ที่เชื่อมต่ออยู่')
      }
      if (!ethers.isAddress(recipient.trim())) {
        throw new Error('กรุณากรอกที่อยู่กระเป๋าผู้รับให้ถูกต้อง')
      }
      if (!amount.trim()) {
        throw new Error('กรุณากรอกจำนวนเงิน')
      }

      const value = ethers.parseEther(amount.trim())
      if (value <= 0n) throw new Error('จำนวนเงินต้องมากกว่า 0')

      setDraft({
        recipient: ethers.getAddress(recipient.trim()),
        amount: ethers.formatEther(value),
        value,
      })
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'ตรวจสอบข้อมูลการจ่ายไม่สำเร็จ'
      )
    }
  }

  const sendPayment = async () => {
    if (!draft) return
    setSending(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      await sdk.txs.send({
        txs: [
          {
            to: draft.recipient,
            value: draft.value.toString(),
            data: '0x',
          },
        ],
      })
      setSuccessMessage('ส่งคำขอไปยัง Safe แล้ว กรุณายืนยันธุรกรรมใน Safe')
      setDraft(null)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'ส่งคำขอชำระเงินไม่สำเร็จ'
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="wallet-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="≠ หน้าหลัก">
          <span className="brand-mark">≠</span>
          <span>ไม่เหมือนใคร</span>
        </a>
        <div className={`connection ${connected ? 'is-connected' : ''}`}>
          <span className="connection-dot" />
          {connected ? currency : 'ยังไม่เชื่อมต่อ'}
        </div>
      </header>

      <section className="wallet-card" aria-labelledby="page-title">
        <div className="eyebrow">กระเป๋าเงินดิจิทัล · {currency}</div>
        <h1 id="page-title">จ่ายง่าย แค่สแกน</h1>
        <p className="intro">
          สแกน QR หรือกรอกที่อยู่ผู้รับ ใส่จำนวนเงิน แล้วส่งคำขอให้ Safe ยืนยัน
        </p>

        <div className="safe-account">
          <div className="account-icon" aria-hidden="true">
            ≠
          </div>
          <div className="account-copy">
            <span>กระเป๋าที่เชื่อมต่อ</span>
            <strong>
              {connected && safe?.safeAddress
                ? `${safe.safeAddress.slice(0, 6)}…${safe.safeAddress.slice(-4)}`
                : 'เปิดผ่านแอป Safe เพื่อเริ่มใช้งาน'}
            </strong>
          </div>
          <span className={`account-status ${connected ? 'online' : ''}`}>
            {connected ? 'พร้อมใช้' : 'ออฟไลน์'}
          </span>
        </div>

        <div className="form-section">
          <label htmlFor="recipient">ผู้รับ</label>
          <div className="recipient-row">
            <input
              id="recipient"
              autoComplete="off"
              spellCheck={false}
              placeholder="วางที่อยู่กระเป๋า 0x…"
              value={recipient}
              onChange={event => setRecipient(event.target.value)}
            />
            <button
              className="scan-button"
              type="button"
              onClick={() => {
                setScannerError('')
                setScannerOpen(true)
              }}
            >
              <span aria-hidden="true">▦</span>
              สแกน QR
            </button>
          </div>
        </div>

        <div className="form-section amount-section">
          <label htmlFor="amount">จำนวนที่ต้องการส่ง</label>
          <div className="amount-input">
            <input
              id="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={event => setAmount(event.target.value)}
            />
            <span>{currency}</span>
          </div>
          <p className="field-note">ส่งได้เฉพาะเหรียญหลักของเครือข่ายนี้</p>
        </div>

        {errorMessage && (
          <div className="notice error-notice" role="alert">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div className="notice success-notice" role="status">
            {successMessage}
          </div>
        )}

        <button
          className="primary-button"
          type="button"
          disabled={!connected || sending}
          onClick={createDraft}
        >
          ตรวจสอบรายการ
          <span aria-hidden="true">→</span>
        </button>

        <p className="security-note">
          ทุกธุรกรรมต้องตรวจสอบและยืนยันใน Safe ก่อนส่งจริง
        </p>
      </section>

      <footer className="page-footer">
        <span>≠</span> เรียบง่าย โปร่งใส อยู่ในการควบคุมของคุณ
      </footer>

      {scannerOpen && (
        <div className="modal-backdrop" role="presentation">
          <section
            className="scanner-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scanner-title"
          >
            <div className="modal-heading">
              <div>
                <span className="eyebrow">สแกนเพื่อจ่าย</span>
                <h2 id="scanner-title">สแกน QR ของผู้รับ</h2>
              </div>
              <button
                className="close-button"
                type="button"
                aria-label="ปิดหน้าสแกน"
                onClick={() => setScannerOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="camera-frame">
              <video ref={videoRef} muted playsInline />
              <span className="scan-corner top-left" />
              <span className="scan-corner top-right" />
              <span className="scan-corner bottom-left" />
              <span className="scan-corner bottom-right" />
            </div>
            <p className="scanner-help">
              วาง QR ให้อยู่ในกรอบ ระบบจะอ่านที่อยู่ให้อัตโนมัติ
            </p>
            {scannerError && (
              <div className="notice error-notice" role="alert">
                {scannerError}
              </div>
            )}
            <button
              className="secondary-button"
              type="button"
              onClick={() => setScannerOpen(false)}
            >
              กรอกที่อยู่ด้วยตนเอง
            </button>
          </section>
        </div>
      )}

      {draft && (
        <div className="modal-backdrop" role="presentation">
          <section
            className="review-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-title"
          >
            <div className="modal-heading">
              <div>
                <span className="eyebrow">ตรวจสอบก่อนส่ง</span>
                <h2 id="review-title">ยืนยันรายการ</h2>
              </div>
              <button
                className="close-button"
                type="button"
                aria-label="ปิดหน้าตรวจสอบ"
                onClick={() => setDraft(null)}
              >
                ×
              </button>
            </div>
            <div className="review-amount">
              <strong>{draft.amount}</strong>
              <span>{currency}</span>
            </div>
            <div className="review-recipient">
              <span>ส่งไปยัง</span>
              <code>{draft.recipient}</code>
            </div>
            <p className="review-warning">
              ตรวจสอบผู้รับและจำนวนให้ถูกต้อง
              ธุรกรรมที่ยืนยันแล้วอาจย้อนกลับไม่ได้
            </p>
            <button
              className="primary-button"
              type="button"
              disabled={sending}
              onClick={() => void sendPayment()}
            >
              {sending ? 'กำลังส่งคำขอ…' : 'ส่งคำขอให้ Safe ยืนยัน'}
              {!sending && <span aria-hidden="true">→</span>}
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={sending}
              onClick={() => setDraft(null)}
            >
              กลับไปแก้ไข
            </button>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
