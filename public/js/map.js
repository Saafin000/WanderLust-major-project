mapboxgl.accessToken = mapToken;

const map = new mapboxgl.Map({
    container: "map",
    center: listing.geometry.coordinates,
    zoom: 9,
});

const popupContent = document.createElement("div");
const popupTitle = document.createElement("h4");
popupTitle.textContent = listing.title || "";
const popupNote = document.createElement("p");
popupNote.textContent = "Exact location will be provided after booking";
popupContent.appendChild(popupTitle);
popupContent.appendChild(popupNote);

new mapboxgl.Marker({ color: "Red" })
    .setLngLat(listing.geometry.coordinates)
    .setPopup(new mapboxgl.Popup({ offset: 25 }).setDOMContent(popupContent))
    .addTo(map);
