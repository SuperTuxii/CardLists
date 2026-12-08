export const FALLBACK_COVER_SRC = "https://cdn.anisearch.com/images/anime/cover/0_600.webp";

export function getLanguageName(code, displayLocale = 'en') {
    try {
        const formatter = new Intl.DisplayNames([displayLocale], { type: 'language' });
        return formatter.of(code);
    } catch (error) {
        console.warn(error);
        return code;
    }
}

export function getLanguageImage(code) {
    if (code === "zh") code = "cn";
    return `https://cdn.anisearch.com/media/country/1x1/${code.toLowerCase()}.svg`
    // return `https://cdn.anisearch.com/media/country/${code.toLowerCase()}.webp`
}

export function getOwnedFilmUrl(filmId) {
    return `http://192.168.2.1/filme/filme.php?operation=view&pk0=${filmId}`;
}

export function getPublishStatusClass(status) {
    return "publish" + status.charAt(0).toUpperCase() + status.slice(1);
}