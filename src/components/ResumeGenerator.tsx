import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  MAX_RESUME_GENERATION_LENGTH,
  requestGeneratedResume,
  type GeneratedResume,
  type ResumeProfile,
  type ResumeSource,
} from '../lib/api';
import { extractText, MAX_RESUME_FILE_SIZE_MB, MAX_RESUME_PDF_PAGES } from '../lib/extract';
import { FileIcon, SparkIcon } from './Icons';
import { ResumeReview } from './ResumeReview';
import './ResumeGenerator.css';

const MAX_LENGTH_LABEL = MAX_RESUME_GENERATION_LENGTH.toLocaleString('pt-BR');

const CONTACT_FIELDS = [
  { key: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
  { key: 'phone', label: 'Telefone', type: 'tel', autoComplete: 'tel' },
  { key: 'location', label: 'Cidade e estado', type: 'text', autoComplete: 'address-level2' },
] as const;

const PROFESSIONAL_FIELDS = [
  { key: 'summary', label: 'Resumo profissional', hint: 'Área de atuação e principais competências.' },
  { key: 'experience', label: 'Experiência', hint: 'Cargo, empresa, período, atividades e resultados.' },
  { key: 'education', label: 'Formação', hint: 'Curso, instituição e período.' },
  { key: 'skills', label: 'Habilidades', hint: 'Ferramentas, tecnologias e conhecimentos.' },
  { key: 'projects', label: 'Projetos', hint: 'O que você fez, quais ferramentas usou e o resultado.' },
  { key: 'certifications', label: 'Certificações e cursos', hint: 'Nome, instituição e ano.' },
  { key: 'languages', label: 'Idiomas', hint: 'Idioma e nível de domínio.' },
] as const;

type InputError = { field: 'job' | 'file' | 'name' | 'profile' | 'submit'; message: string };
type GenerationPhase = 'reading' | 'generating';

const STEPS = [
  { id: 'job', label: 'Vaga', title: 'Gerar currículo para uma vaga', description: 'Cole a descrição completa para adaptar o currículo à oportunidade.' },
  { id: 'profile', label: 'Perfil', title: 'Informe seu perfil', description: 'Use seu currículo atual ou preencha os dados que você quer incluir.' },
  { id: 'review', label: 'Revisão', title: 'Revise seu currículo ATS', description: 'Confira a prévia, ajuste o texto e baixe a versão revisada.' },
] as const;

type Step = typeof STEPS[number]['id'];

export function ResumeGenerator() {
  const id = useId();
  const [jobDescription, setJobDescription] = useState('');
  const [kind, setKind] = useState<ResumeSource['kind']>('resume');
  const [file, setFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<ResumeProfile>({ name: '' });
  const [result, setResult] = useState<GeneratedResume | null>(null);
  const [step, setStep] = useState<Step>('job');
  const [phase, setPhase] = useState<GenerationPhase | null>(null);
  const [error, setError] = useState<InputError | null>(null);

  const generation = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const jobField = useRef<HTMLTextAreaElement>(null);
  const fileField = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const firstProfessionalField = useRef<HTMLTextAreaElement>(null);
  const focusHeading = useRef(false);

  useEffect(() => () => {
    generation.current?.abort();
    generation.current = null;
  }, []);

  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (phase || !error) return;
    const fields = { job: jobField, file: fileField, name: nameField, profile: firstProfessionalField };
    if (error.field !== 'submit') fields[error.field].current?.focus();
  }, [error, phase]);

  const errorId = `${id}-error`;
  const busy = phase !== null;
  const jobLength = jobDescription.trim().length;
  const profileLength = Object.values(profile).reduce((sum, value) => sum + value.trim().length, 0);
  const activeStep = STEPS.findIndex(({ id: stepId }) => stepId === step);

  const fieldError = (field: InputError['field']) => error?.field === field && (
    <p className="resume-generator__error" id={errorId} role="alert">{error.message}</p>
  );

  const updateProfile = (key: keyof ResumeProfile, value: string) => {
    setProfile((previous) => ({ ...previous, [key]: value }));
    if (error?.field === 'profile' || (error?.field === 'name' && key === 'name')) setError(null);
  };

  const goTo = (nextStep: Step) => {
    if (nextStep === step) return;
    focusHeading.current = true;
    setStep(nextStep);
    setError(null);
  };

  const cancel = () => {
    generation.current?.abort();
    generation.current = null;
    setPhase(null);
  };

  const validateJob = () => {
    const job = jobDescription.trim();
    if (!job || job.length > MAX_RESUME_GENERATION_LENGTH) {
      goTo('job');
      setError({
        field: 'job',
        message: job ? `A descrição deve ter até ${MAX_LENGTH_LABEL} caracteres.` : 'Cole a descrição da vaga.',
      });
      return null;
    }
    return job;
  };

  const generate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (generation.current) return;
    setError(null);
    const job = validateJob();
    if (!job) return;

    if (kind === 'manual') {
      if (!profile.name.trim()) {
        setError({ field: 'name', message: 'Informe seu nome.' });
        return;
      }
      if (!PROFESSIONAL_FIELDS.some(({ key }) => profile[key]?.trim())) {
        setError({ field: 'profile', message: 'Preencha pelo menos um campo profissional.' });
        return;
      }
      if (profileLength > MAX_RESUME_GENERATION_LENGTH) {
        setError({ field: 'profile', message: `Os dados pessoais e profissionais devem somar até ${MAX_LENGTH_LABEL} caracteres.` });
        return;
      }
    }

    const request = new AbortController();
    generation.current = request;

    try {
      let source: ResumeSource;
      if (kind === 'resume') {
        if (!file || !/\.(pdf|docx|txt)$/i.test(file.name)) {
          setError({ field: 'file', message: 'Selecione um currículo em PDF, DOCX ou TXT.' });
          return;
        }
        setPhase('reading');
        const extracted = await extractText(file, { requireCompletePdf: true, signal: request.signal });
        if (generation.current !== request) return;
        if (!extracted.ok || extracted.text.length > MAX_RESUME_GENERATION_LENGTH) {
          setError({
            field: 'file',
            message: extracted.ok
              ? `O texto do currículo passa de ${MAX_LENGTH_LABEL} caracteres. Envie uma versão menor.`
              : extracted.reason,
          });
          return;
        }
        source = { kind: 'resume', text: extracted.text };
      } else {
        source = { kind: 'manual', profile };
      }

      setPhase('generating');
      const generated = await requestGeneratedResume(job, source, request.signal);
      if (generation.current !== request) return;
      setResult(generated);
      goTo('review');
    } catch (failure) {
      if (generation.current !== request) return;
      setError({
        field: 'submit',
        message: failure instanceof Error ? failure.message : 'Não consegui gerar o currículo. Tente novamente.',
      });
    } finally {
      if (generation.current === request) {
        generation.current = null;
        setPhase(null);
      }
    }
  };

  return (
    <div className="tab-content resume-generator">
      <ol className="resume-generator__steps" aria-label="Etapas da geração" role="list">
        {STEPS.map(({ id: stepId, label }, index) => (
          <li key={stepId} aria-current={stepId === step ? 'step' : undefined} data-completed={index < activeStep}>
            {index < activeStep ? (
              <button
                type="button"
                aria-label={stepId === 'job' ? 'Voltar à vaga' : 'Voltar ao perfil'}
                disabled={busy}
                onClick={() => goTo(stepId)}
              >
                <span aria-hidden="true">{index + 1}</span> {label}
              </button>
            ) : (
              <span><span aria-hidden="true">{index + 1}</span> {label}</span>
            )}
          </li>
        ))}
      </ol>

      <header className="tab-intro">
        <h2 ref={heading} tabIndex={-1}>{STEPS[activeStep].title}</h2>
        <p>{STEPS[activeStep].description}</p>
      </header>

      {step === 'job' && (
        <form className="resume-generator__form" onSubmit={(event) => {
          event.preventDefault();
          if (validateJob()) goTo('profile');
        }}>
          <div className="resume-generator__field">
            <label htmlFor={`${id}-job`}>Descrição da vaga</label>
            <textarea
              id={`${id}-job`}
              ref={jobField}
              rows={7}
              value={jobDescription}
              onChange={(event) => {
                setJobDescription(event.target.value);
                if (error?.field === 'job') setError(null);
              }}
              readOnly={busy}
              aria-required="true"
              aria-invalid={error?.field === 'job'}
              aria-describedby={`${id}-job-help${error?.field === 'job' ? ` ${errorId}` : ''}`}
              placeholder="Cole as responsabilidades, os requisitos e os diferenciais da vaga."
            />
            <span className={jobLength > MAX_RESUME_GENERATION_LENGTH ? 'resume-generator__error' : 'resume-generator__help'} id={`${id}-job-help`}>
              {jobLength.toLocaleString('pt-BR')} / {MAX_LENGTH_LABEL} caracteres
            </span>
            {fieldError('job')}
          </div>
          <div className="resume-generator__actions">
            <button type="submit" className="btn resume-generator__primary">Continuar para perfil</button>
            {result && <button type="button" className="btn ghost" onClick={() => goTo('review')}>Ver prévia atual</button>}
          </div>
        </form>
      )}

      {step === 'profile' && (
        <form className="resume-generator__form" onSubmit={(event) => void generate(event)}>
          <fieldset className="resume-generator__source" disabled={busy}>
            <legend>Como você quer informar seus dados?</legend>
            <div className="resume-generator__grid">
              <label className="resume-generator__choice">
                <input type="radio" name={`${id}-source`} value="resume" checked={kind === 'resume'} onChange={() => { setKind('resume'); setError(null); }} />
                Enviar currículo completo
              </label>
              <label className="resume-generator__choice">
                <input type="radio" name={`${id}-source`} value="manual" checked={kind === 'manual'} onChange={() => { setKind('manual'); setError(null); }} />
                Preencher meus dados
              </label>
            </div>
          </fieldset>

          {kind === 'resume' ? (
            <div className="resume-generator__field">
              <label htmlFor={`${id}-file`}>Arquivo do currículo</label>
              <div className="resume-generator__picker">
                <FileIcon size={17} />
                <span aria-hidden="true">{file ? 'Trocar arquivo' : 'Selecionar arquivo'}</span>
                <input
                  id={`${id}-file`}
                  ref={fileField}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  disabled={busy}
                  aria-invalid={error?.field === 'file'}
                  aria-describedby={`${id}-file-help${file ? ` ${id}-file-name` : ''}${error?.field === 'file' ? ` ${errorId}` : ''}`}
                  onChange={(event) => {
                    const next = event.target.files?.[0];
                    if (next) {
                      setFile(next);
                      setError(null);
                    }
                    event.target.value = '';
                  }}
                />
              </div>
              {file && <span className="resume-generator__filename" id={`${id}-file-name`}>Selecionado: {file.name}</span>}
              <span className="resume-generator__help" id={`${id}-file-help`}>
                PDF, DOCX ou TXT de até {MAX_RESUME_FILE_SIZE_MB} MB. PDFs precisam ter texto selecionável e até {MAX_RESUME_PDF_PAGES} páginas. Limite de {MAX_LENGTH_LABEL} caracteres de texto.
              </span>
              {fieldError('file')}
            </div>
          ) : (
            <>
              <fieldset className="resume-generator__data">
                <legend>Nome e contato</legend>
                <div className="resume-generator__grid">
                  <div className="resume-generator__field">
                    <label htmlFor={`${id}-name`}>Nome completo</label>
                    <input
                      id={`${id}-name`}
                      ref={nameField}
                      value={profile.name}
                      onChange={(event) => updateProfile('name', event.target.value)}
                      autoComplete="name"
                      readOnly={busy}
                      aria-required="true"
                      aria-invalid={error?.field === 'name'}
                      aria-describedby={error?.field === 'name' ? errorId : undefined}
                    />
                    {fieldError('name')}
                  </div>
                  {CONTACT_FIELDS.map(({ key, label, type, autoComplete }) => (
                    <label className="resume-generator__field" key={key}>
                      <span>{label}</span>
                      <input type={type} value={profile[key] ?? ''} onChange={(event) => updateProfile(key, event.target.value)} autoComplete={autoComplete} readOnly={busy} />
                    </label>
                  ))}
                  <label className="resume-generator__field resume-generator__wide">
                    <span>Links profissionais</span>
                    <textarea rows={2} value={profile.links ?? ''} onChange={(event) => updateProfile('links', event.target.value)} placeholder="LinkedIn, portfólio ou GitHub." readOnly={busy} />
                  </label>
                </div>
              </fieldset>

              <fieldset className="resume-generator__data" aria-describedby={`${id}-professional-help${error?.field === 'profile' ? ` ${errorId}` : ''}`}>
                <legend>Dados profissionais</legend>
                <p className="resume-generator__help" id={`${id}-professional-help`}>
                  Preencha pelo menos um campo. Os dados pessoais e profissionais podem somar até {MAX_LENGTH_LABEL} caracteres.
                </p>
                {fieldError('profile')}
                <div className="resume-generator__grid">
                  {PROFESSIONAL_FIELDS.map(({ key, label, hint }) => (
                    <label className="resume-generator__field" key={key}>
                      <span>{label}</span>
                      <textarea ref={key === 'summary' ? firstProfessionalField : undefined} rows={3} value={profile[key] ?? ''} onChange={(event) => updateProfile(key, event.target.value)} placeholder={hint} readOnly={busy} aria-describedby={key === 'summary' && error?.field === 'profile' ? errorId : undefined} />
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <div className="resume-generator__submit">
            <p className="resume-generator__help">A vaga e seus dados são enviados ao modelo configurado para gerar o currículo.</p>
            {fieldError('submit')}
            {phase && (
              <p className="resume-generator__status" role="status">
                <span className="spinner" aria-hidden="true" />
                {phase === 'reading' ? 'Lendo o arquivo selecionado…' : 'O modelo está preparando o currículo…'}
              </p>
            )}
            <div className="resume-generator__actions">
              <button type="submit" className="btn resume-generator__primary" disabled={busy}>
                <SparkIcon size={17} /> {result ? 'Gerar outra versão' : 'Gerar currículo ATS'}
              </button>
              {busy ? (
                <button type="button" className="btn ghost" onClick={cancel}>Cancelar geração</button>
              ) : result && <button type="button" className="btn ghost" onClick={() => goTo('review')}>Ver prévia atual</button>}
            </div>
          </div>
        </form>
      )}

      {step === 'review' && result && (
        <ResumeReview
          result={result}
          onEdit={(text) => setResult({ ...result, resume: { text } })}
        />
      )}
    </div>
  );
}
