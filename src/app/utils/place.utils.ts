/**
 * Turns an ISO 3166-1 alpha-3 country code ('NLD', 'fra', ...) into a flag
 * emoji using regional indicator symbols. Returns '' for missing/invalid input.
 */
export function flagEmoji(iso3: string | null | undefined): string {
    if (!iso3) return '';
    const code = iso3.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return '';
    return String.fromCodePoint(...[...code].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}

/**
 * Formats a place line like "Kerkrade, Limburg" — the province is appended
 * only when it actually differs from the place name (e.g. not "Utrecht, Utrecht").
 */
export function placeLabel(place: string | null | undefined, province: string | null | undefined): string {
    if (!place) return '';
    if (province && province.trim().toLowerCase() !== place.trim().toLowerCase()) {
        return `${place}, ${province}`;
    }
    return place;
}
