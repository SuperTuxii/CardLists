export const FALLBACK_COVER_SRC = "https://cdn.anisearch.com/images/anime/cover/0_600.webp";
export const generalAnisearchUrlRegex = /^https:\/\/www\.anisearch\.[^/]+\/(\w+)\/(\d+),?([^/]*)?$/;
export const strictAnisearchUrlRegex = /^https:\/\/www\.anisearch\.com\/(\w+)\/(\d+),?([^/]*)?$/;

export const mediaTypes = Object.freeze([
    "anime",
    "manga"
]);
export const publishStatusValues = Object.freeze({
    "Upcoming": "upcoming",
    "Ongoing": "ongoing",
    "Completed": "done",
    "Canceled": "abandoned",
    "On Hold": "hold",
});
export const statusValues = Object.freeze([
    "ongoing",
    "queue",
    "done",
    "hold",
    "abandoned"
]);
export const ownStatusValues = Object.freeze([
    "unknown",
    "planned",
    "ongoing",
    "owned"
]);
