import {generalAnisearchUrlRegex, mediaTypes} from "./constants.js";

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
    return "publish" + capitalizeFirstLetter(status);
}

export function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

export function camelCaseToWords(str) {
    const words = str.replace(/([a-z\d])([A-Z])/g, "$1 $2").trim();
    return capitalizeFirstLetter(words);
}

export function getTypeIdFromAnisearchURL(url, validateType = true) {
    if (url.startsWith("anisearch."))
        url = "www." + url;
    if (url.startsWith("www."))
        url = "https://" + url;
    if (/^\w+\/\d+$/.test(url))
        url = "https://www.anisearch.com/" + url;
    if (!generalAnisearchUrlRegex.test(url))
        throw "Couldn't get the id from url: The URL is not of the required format";
    const type = url.replace(generalAnisearchUrlRegex, "$1");
    if (validateType && !(mediaTypes.includes(type)))
        throw `Couldn't get the id from url: Unknown media type "${type}"`;
    return [type, url.replace(generalAnisearchUrlRegex, "$2")];
}

export function getAnisearchURL(type, id) {
    return `https://www.anisearch.com/${type}/${id}`
}