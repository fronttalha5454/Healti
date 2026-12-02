import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Lock, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { CoachNote, CreateProgramRequest, ImportResult, PackageView, ProgramDetail, StudentDetail, StudentInput } from '@contract';
import { NotebookPreview } from '@/components/NotebookPreview';
import { PageHeader } from '@/components/Shell';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/api';
import { formatDateTr, formatTRY } from '@/lib/format';
import { keys, useImportStatus, useStudents } from '@/lib/queries';
import { compressImage } from './compressImage';

type Target = 'existing' | 'new' | 'template';
type NoteUse = 'private' | 'program' | 'skip';

export default function ImportPage() {
  const [params] = useSearchParams();
  const status = useImportStatus();
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<{ name: string; dataUrl: string }[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const parse = useMutation({
    mutationFn: (t: string) => post<ImportResult>('/coach/import/parse', { text: t }),
    onSuccess: setResult,
  });
  const transcribe = useMutation({
    mutationFn: () => post<ImportResult>('/coach/import/transcribe', { images: photos.map((p) => p.dataUrl) }),
    onSuccess: (r) => {
      setText(r.text);
      setResult(r);
    },
  });

  async function addPhotos(files: FileList | null) {
    setPhotoError(null);
    if (!files) return;
    const room = 4 - photos.length;
    const picked = [...files].slice(0, room);
    try {
      const encoded = await Promise.all(picked.map(async (f) => ({ name: f.name, dataUrl: await compressImage(f) })));
      setPhotos((prev) => [...prev, ...encoded]);
      if (files.length > room) setPhotoError('Tek seferde en fazla 4 sayfa okunabilir.');
    } catch {
      setPhotoError('Bu fotoğraf açılamadı. JPEG ya da PNG olarak kaydedip tekrar dene.');
    }
  }

  return (
    <>
      <PageHeader title="Defterden aktar" meta="Defter sayfanın fotoğrafını ya da yazısını ver; hareketleri, set ve tekrarları ayırıp düzenlenebilir bir taslak hazırlarım." />
      <div className="grid gap-8 xl:grid-cols-[400px_1fr]">
        <section aria-labelledby="step1" className="space-y-5">
          <h2 id="step1">1. Sayfayı getir</h2>
          {status.data?.transcription ? (
            <div className="sheet px-5 py-4">
              <p className="mb-3 text-[15px]">Sayfaları sırasıyla seç (en fazla 4). Fotoğraf net ve düz olursa daha iyi okunur.</p>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 border-dashed border-line px-4 py-6 text-ink hover:border-ink/50">
                <Camera size={20} aria-hidden />
                <span className="font-medium">Fotoğraf seç</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addPhotos(e.target.files)} />
              </label>
              {photos.length ? (
                <ol className="mt-3 grid grid-cols-4 gap-2">
                  {photos.map((p, i) => (
                    <li key={i} className="relative">
                      <img src={p.dataUrl} alt={`${i + 1}. sayfa`} className="aspect-[3/4] w-full rounded object-cover" />
                      <span className="absolute top-1 left-1 rounded bg-graphite/80 px-1.5 text-[12px] text-white">{i + 1}</span>
                      <button
                        type="button"
                        aria-label={`${i + 1}. sayfayı kaldır`}
                        className="absolute top-1 right-1 rounded bg-paper/90 p-0.5"
                        onClick={() => setPhotos((prev) => prev.filter((_, k) => k !== i))}
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
              {photoError ? <p className="mt-2 text-[14px] text-margin">{photoError}</p> : null}
              <Button variant="primary" className="mt-4 w-full" disabled={!photos.length} loading={transcribe.isPending} onClick={() => transcribe.mutate()}>
                {transcribe.isPending ? 'Okunuyor, 20-40 sn sürebilir' : 'Fotoğrafları oku'}
              </Button>
              {transcribe.error ? <p className="mt-2 text-[14px] text-margin">{transcribe.error.message}</p> : null}
            </div>
          ) : (
            <p className="rounded-[var(--radius-control)] bg-paper px-4 py-3 text-[15px] text-muted">
              Fotoğraftan okuma bu sunucuda kapalı. Sayfadaki yazıyı aşağıya yapıştır ya da yaz; telefonunun kamera uygulaması yazıyı kopyalayabilir.
            </p>
          )}
          <Field label="Defter metni" hint='Her defter satırı ayrı satırda. Örn. "3. gün Karın-Bacak", "Leg press = 4x8-10".'>
            {(p) => <Textarea {...p} rows={14} className="font-mono text-[14px]" value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <Button variant={status.data?.transcription ? 'secondary' : 'primary'} className="w-full" disabled={!text.trim()} loading={parse.isPending} onClick={() => parse.mutate(text)}>
            Metni ayrıştır
          </Button>
          {parse.error ? <p className="text-[14px] text-margin">{parse.error.message}</p> : null}
        </section>

        <section aria-labelledby="step2" className="min-w-0">
          <h2 id="step2" className="mb-4">
            2. Kontrol et ve kaydet
          </h2>
          {result ? <Review key={result.text} result={result} preselect={params.get('ogrenci')} /> : <p className="text-muted">Ayrıştırınca taslak burada, defter sayfası gibi görünür.</p>}
        </section>
      </div>
    </>
  );
}

function Review({ result, preselect }: { result: ImportResult; preselect: string | null }) {
  const { draft, program } = result;
  const students = useStudents('active');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [target, setTarget] = useState<Target>(preselect ? 'existing' : draft.meta.studentName ? 'new' : 'existing');
  const [studentId, setStudentId] = useState(preselect ?? '');
  const [newName, setNewName] = useState(draft.meta.studentName ?? '');
  const [title, setTitle] = useState(program.title);
  const amount = draft.meta.paidKurus ?? draft.meta.priceKurus;
  const [addPackage, setAddPackage] = useState(Boolean(amount));
  const [noteUse, setNoteUse] = useState<NoteUse[]>(() => draft.coachNoteSuggestions.map(() => 'private'));

  const save = useMutation({
    mutationFn: async () => {
      const programNotes = draft.coachNoteSuggestions.filter((_, i) => noteUse[i] === 'program');
      const privateNotes = draft.coachNoteSuggestions.filter((_, i) => noteUse[i] === 'private');
      const pkg = addPackage && amount ? { startDate: draft.meta.date ?? null, durationDays: 30, priceKurus: amount, initialPaymentKurus: draft.meta.paidKurus ?? 0, method: 'cash' as const } : null;

      let sid: string | null = null;
      if (target === 'new') {
        const created = await post<StudentDetail>('/coach/students', { fullName: newName, firstPackage: pkg } satisfies StudentInput);
        sid = created.id;
      } else if (target === 'existing') {
        if (!studentId) throw new Error('Programı kaydedeceğin öğrenciyi seç.');
        sid = studentId;
        if (pkg) await post<PackageView[]>(`/coach/students/${sid}/packages`, pkg);
      }
      const body: CreateProgramRequest = {
        program: { ...program, title, notes: programNotes.length ? programNotes.join('\n') : null },
        ...(sid ? { studentId: sid } : { isTemplate: true }),
        source: 'import',
      };
      const created = await post<ProgramDetail>('/coach/programs', body);
      if (sid) for (const note of privateNotes) await post<CoachNote>(`/coach/students/${sid}/notes`, { body: note, category: 'strategy' });
      return created;
    },
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      queryClient.invalidateQueries({ queryKey: keys.allStudents });
      queryClient.invalidateQueries({ queryKey: keys.dashboard });
      toast('Taslak kaydedildi. Kontrol edip aktif et.');
      navigate(`/programlar/${p.id}`);
    },
  });

  return (
    <div className="space-y-6">
      {draft.warnings.length ? (
        <div role="status" className="rounded-[var(--radius-control)] border border-amber/30 bg-amber-soft px-4 py-3 text-amber">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert size={16} aria-hidden /> {draft.warnings.length} satırı kontrol et
          </p>
          <ul className="mt-1 space-y-0.5 text-[14px]">
            {draft.warnings.map((w, i) => (
              <li key={i}>
                {w.line}. satır, "{w.text}": {w.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <NotebookPreview days={program.days} emptyText="Bu metinde hareket bulunamadı. Her hareketi ayrı satıra yazdığından emin ol." />

      {draft.coachNoteSuggestions.length ? (
        <div className="sheet px-5 py-4">
          <h3 className="flex items-center gap-2">
            <Lock size={16} aria-hidden /> Sayfadaki serbest notlar
          </h3>
          <p className="mb-3 text-[14px] text-muted">Hareket olmayan yazılar öğrenciye gösterilmez; istersen program notu yapabilirsin.</p>
          <ul className="space-y-3">
            {draft.coachNoteSuggestions.map((n, i) => (
              <li key={i} className="flex flex-wrap items-start gap-3">
                <p className="min-w-0 flex-1 italic">“{n}”</p>
                <label className="sr-only" htmlFor={`note-use-${i}`}>
                  Bu not ne olsun?
                </label>
                <Select
                  id={`note-use-${i}`}
                  className="w-52"
                  value={noteUse[i]}
                  onChange={(e) => setNoteUse((prev) => prev.map((v, k) => (k === i ? (e.target.value as NoteUse) : v)))}
                >
                  <option value="private">Gizli not olarak kaydet</option>
                  <option value="program">Öğrenciye program notu</option>
                  <option value="skip">Kaydetme</option>
                </Select>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form
        className="sheet space-y-4 px-5 py-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Field label="Program adı">{(p) => <Input {...p} required value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Nereye kaydedilsin?</legend>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ['existing', 'Mevcut öğrenci'],
                ['new', 'Yeni öğrenci'],
                ['template', 'Şablon kütüphanesi'],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name="target" className="size-4 accent-ink" checked={target === v} onChange={() => setTarget(v)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {target === 'existing' ? (
          <Field label="Öğrenci">
            {(p) => (
              <Select {...p} required value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Seç</option>
                {(students.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        {target === 'new' ? <Field label="Öğrencinin adı">{(p) => <Input {...p} required value={newName} onChange={(e) => setNewName(e.target.value)} />}</Field> : null}
        {target !== 'template' && amount ? (
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 size-4 accent-ink" checked={addPackage} onChange={(e) => setAddPackage(e.target.checked)} />
            <span>
              Sayfadaki ödemeyi 30 günlük paket olarak ekle: {draft.meta.date ? `${formatDateTr(draft.meta.date)} başlangıç, ` : ''}
              {formatTRY(amount)} {draft.meta.paidKurus ? 'ödendi' : 'ücret'}
            </span>
          </label>
        ) : null}
        {save.error ? (
          <p role="alert" className="text-margin">
            {save.error.message}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={save.isPending}>
          Taslağı kaydet ve düzenle
        </Button>
      </form>
    </div>
  );
}
