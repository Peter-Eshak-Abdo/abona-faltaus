// Client-safe (no data imports).
import type { LiturgyDocument, ParticipantRole } from './types';

export function filterLiturgySections(
  doc: LiturgyDocument,
  options: {
    role?: ParticipantRole;
    searchQuery?: string;
    groupId?: string;
  }
) {
  const { role = 'all', searchQuery = '', groupId } = options;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return doc.groups
    .filter((group) => !groupId || group.id === groupId)
    .map((group) => {
      const filteredSections = group.sections.filter((section) => {
        if (role !== 'all' && section.speaker !== role && section.speaker !== 'all') {
          return false;
        }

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