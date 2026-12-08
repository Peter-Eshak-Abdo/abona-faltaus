import { TasbehaDocument, ParticipantRole } from './types';
import elnozhaTasbehaData from './data/elnozha_tasbeha.json';
import { kiahkTasbeha } from './data/kiahk';

export * from './types';

// الملفات الثلاثة الكاملة المستخرجة بالكامل من باوربوينت كنيسة السيدة العذراء بالنزهة (عشية - نصف الليل - باكر)
export const ALL_TASBEHA: TasbehaDocument[] = [
  ...(elnozhaTasbehaData as unknown as TasbehaDocument[]),
  kiahkTasbeha,
];

export function getTasbehaById(id: string): TasbehaDocument {
  const found = ALL_TASBEHA.find((t) => t.id === id || t.slug === id);
  return found || ALL_TASBEHA[0];
}

export function filterTasbehaSections(
  doc: TasbehaDocument,
  options: {
    role?: ParticipantRole;
    searchQuery?: string;
    groupId?: string;
    tone?: 'adam' | 'watos' | 'both';
  }
) {
  const { role = 'all', searchQuery = '', groupId, tone } = options;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return doc.groups
    .filter((group) => !groupId || group.id === groupId)
    .map((group) => {
      const filteredSections = group.sections.filter((section) => {
        // Filter by role
        if (role !== 'all' && section.speaker !== role && section.speaker !== 'all') {
          return false;
        }

        // Filter by tone if specified
        if (tone && tone !== 'both' && section.tone && section.tone !== 'both' && section.tone !== tone) {
          return false;
        }

        // Filter by query
        if (normalizedQuery) {
          const matchTitle =
            section.title.arabic?.toLowerCase().includes(normalizedQuery) ||
            section.title.coptic?.toLowerCase().includes(normalizedQuery) ||
            section.title.english?.toLowerCase().includes(normalizedQuery);

          const matchVerses = section.verses.some(
            (v) =>
              v.arabic.toLowerCase().includes(normalizedQuery) ||
              (v.coptic && v.coptic.toLowerCase().includes(normalizedQuery)) ||
              (v.coptic_arabic && v.coptic_arabic.toLowerCase().includes(normalizedQuery)) ||
              (v.english && v.english.toLowerCase().includes(normalizedQuery))
          );

          return matchTitle || matchVerses;
        }

        return true;
      });

      return {
        ...group,
        sections: filteredSections,
      };
    })
    .filter((group) => group.sections.length > 0);
}
