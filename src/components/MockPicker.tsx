import { FOLLOW_UPS, SCRIPTED_UTTERANCES } from '../conversation/utterances'
import { setDemo, useApp } from '../store/store'

/** Mock STT: choose what the mic "hears". Shown only while mock STT is on.
 * `slim`: one-line version for the home mic dock. */
export function MockPicker({ slim = false }: { slim?: boolean }) {
  const demo = useApp((s) => s.demo)
  const config = useApp((s) => s.config)
  if (!demo.mockStt && config.stt === 'wispr') return null
  return (
    <div className={slim ? 'flex min-w-0 flex-1 items-center gap-2 rounded-2xl border-2 border-dashed border-saffron bg-saffron-soft/60 py-1 pr-1 pl-2' : 'w-full rounded-2xl border-2 border-dashed border-saffron bg-saffron-soft/60 p-2'}>
      <label htmlFor="mock-utt" className={slim ? 'shrink-0 text-sm leading-tight font-bold' : 'block text-base font-bold'}>
        {slim ? <>Mock<br />mic</> : <>Mock mic — next phrase it “hears”</>}
      </label>
      <select
        id="mock-utt"
        value={demo.mockUtterance}
        onChange={(e) => setDemo({ mockUtterance: e.target.value })}
        className={slim ? 'min-h-12 w-full min-w-0 rounded-xl border-2 border-line bg-card px-2 text-base' : 'mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-card px-2 text-lg'}
      >
        <option value="">— choose a phrase —</option>
        <optgroup label="Demo script">
          {SCRIPTED_UTTERANCES.map((u) => (
            <option key={u.id} value={u.text}>{u.id}. {u.text}</option>
          ))}
        </optgroup>
        <optgroup label="Follow-ups">
          {FOLLOW_UPS.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </optgroup>
      </select>
    </div>
  )
}
