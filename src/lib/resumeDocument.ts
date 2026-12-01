const SECTION_HEADINGS = new Set([
  'resumo', 'resumo profissional', 'perfil', 'perfil profissional',
  'summary', 'professional summary', 'professional profile',
  'objetivo', 'objetivo profissional', 'objetivo de carreira', 'objetivo da carreira',
  'objective', 'career objective', 'career goal', 'professional objective',
  'experiencia', 'experiencias', 'experiencia profissional', 'historico profissional',
  'experience', 'professional experience', 'work experience', 'employment history',
  'formacao', 'formacao academica', 'escolaridade', 'education', 'academic background',
  'competencias', 'competencias tecnicas', 'habilidades', 'habilidades tecnicas',
  'habilidades e competencias', 'skills', 'technical skills',
  'projetos', 'projetos relevantes', 'projetos pessoais', 'portfolio', 'projects',
  'cursos', 'certificacoes', 'cursos e certificacoes', 'certificacoes e cursos',
  'certifications', 'training', 'idiomas', 'languages',
  'informacoes adicionais', 'voluntariado', 'premios', 'additional information', 'volunteering', 'awards',
]);

export interface ResumeDocumentLine {
  kind: 'text' | 'bullet' | 'space';
  text: string;
}

interface ResumeDocumentSection {
  heading: string;
  lines: ResumeDocumentLine[];
}

export function isResumeSectionHeading(text: string) {
  const normalized = text.trim().replace(/^(?:#{1,6}\s+)|\s*:\s*$/gu, '')
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ');
  return SECTION_HEADINGS.has(normalized);
}

export function isResumeContactLine(text: string) {
  const parts = text.trim().split(/\s*\|\s*|\s+[–—·•]\s+/u);
  return parts.every((part) => {
    if (/^(?:e-?mail|telefone|tel\.?|celular|whatsapp|phone|mobile|contatos?|contact|cidade|localiza[cç][aã]o|location|linkedin|github|portf[oó]lio|website|site|link)\s*:\s*\S/iu.test(part)) return true;
    if (/^[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}$/u.test(part)) return true;
    if (/^(?:https?:\/\/|www\.|(?:linkedin\.com|github\.com|gitlab\.com|behance\.net)\/)[^\s]+$/iu.test(part)) return true;
    if (!/^[+\d(][\d(). \t\p{Pd}−]+$/u.test(part)) return false;

    const digits = part.replace(/\D/g, '').length;
    return digits >= 8 && digits <= 15 && !/^\d{4}[-.]\d{1,2}[-.]\d{1,2}$|^\d{4}[ .\t\p{Pd}−]+\d{4}$/u.test(part);
  });
}

export function parseResumeDocument(text: string) {
  const lines = text.split(/\r\n?|[\n\u2028\u2029]/u);
  const firstTextLine = lines.findIndex((line) => line.trim());
  const contactLines: string[] = [];
  const sections: ResumeDocumentSection[] = [];

  if (firstTextLine === -1) return { name: '', contactLines, sections };

  const firstLine = lines[firstTextLine];
  const hasName = !isResumeSectionHeading(firstLine) && !isResumeContactLine(firstLine);
  const name = hasName ? firstLine : '';
  const firstContentLine = hasName ? firstTextLine + 1 : firstTextLine;
  let currentSection: ResumeDocumentSection | undefined;
  for (const line of lines.slice(firstContentLine)) {
    if (isResumeSectionHeading(line)) {
      currentSection = { heading: line, lines: [] };
      sections.push(currentSection);
    } else if (currentSection) {
      const kind = !line.trim() ? 'space'
        : /^\s*(?:[-–—•*·▪◦]|\d+[.)])\s+\S/u.test(line) ? 'bullet' : 'text';
      currentSection.lines.push({ kind, text: line });
    } else {
      contactLines.push(line);
    }
  }

  return { name, contactLines, sections };
}
