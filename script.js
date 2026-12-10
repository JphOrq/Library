const storageKey = "Book";
const bookList = document.querySelector("#books");
const bookTemplate = document.querySelector("#book-template");
const search = document.querySelector("#book-search");
const filters = Array.from(document.querySelectorAll("[data-filter]"));
const dialog = document.querySelector("#book-dialog");
const form = document.querySelector("#book-form");
const formError = document.querySelector("#form-error");
const storageError = document.querySelector("#storage-error");
const emptyLibrary = document.querySelector("#empty-library");
const noResults = document.querySelector("#no-results");
const libraryStatus = document.querySelector("#library-status");
const totalBooks = document.querySelector("#total-books");
const readBooks = document.querySelector("#read-books");
const unreadBooks = document.querySelector("#unread-books");
const pageFormatter = new Intl.NumberFormat();

let books = [];
let storageLoaded = false;
let activeFilter = "all";

function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
}

function showMessage(element, message) {
    element.textContent = message;
    element.hidden = !message;
}

function loadLibrary() {
    try {
        const savedBooks = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        if (!Array.isArray(savedBooks)) {
            throw new TypeError("Invalid saved library");
        }

        books = savedBooks;
        storageLoaded = true;
        showMessage(storageError, "");
    } catch {
        storageLoaded = false;
        showMessage(storageError, "Your saved library couldn’t be opened in this browser.");
    }

    renderLibrary();
}

function saveLibrary(nextBooks, errorElement = storageError) {
    try {
        if (!storageLoaded) {
            throw new Error("Saved library unavailable");
        }

        localStorage.setItem(storageKey, JSON.stringify(nextBooks));
    } catch {
        showMessage(errorElement, "Your changes couldn’t be saved in this browser.");
        return false;
    }

    books = nextBooks;
    showMessage(storageError, "");
    return true;
}

function createBookCard(book) {
    const card = bookTemplate.content.firstElementChild.cloneNode(true);
    const status = card.querySelector(".book-status");
    const remove = card.querySelector(".remove-book");
    const pages = Number(book.pages);

    card.querySelector(".book-title").textContent = book.title;
    card.querySelector(".book-author").textContent = book.author;
    card.querySelector(".book-pages").textContent = Number.isFinite(pages)
        ? `${pageFormatter.format(pages)} ${pages === 1 ? "page" : "pages"}`
        : `${book.pages} pages`;

    status.setAttribute("aria-label", `Read status for ${book.title}`);
    status.setAttribute("aria-pressed", String(Boolean(book.read)));
    status.querySelector("span").textContent = book.read ? "Read" : "To read";
    status.querySelector("i").classList.add(book.read ? "fa-check" : "fa-bookmark");
    status.title = book.read ? "Mark as to read" : "Mark as read";
    status.addEventListener("click", () => {
        const updatedBook = { ...book, read: !book.read };
        const nextBooks = books.map((entry) => entry === book ? updatedBook : entry);
        if (saveLibrary(nextBooks)) {
            renderLibrary(updatedBook);
        }
    });

    remove.setAttribute("aria-label", `Remove ${book.title}`);
    remove.title = "Remove book";
    remove.addEventListener("click", () => {
        if (!window.confirm(`Remove “${book.title}” from your library?`)) {
            return;
        }

        if (saveLibrary(books.filter((entry) => entry !== book))) {
            renderLibrary();
            search.focus();
            libraryStatus.textContent = `Removed ${book.title}.`;
        }
    });

    return card;
}

function renderLibrary(bookToFocus) {
    const query = normalize(search.value);
    const completedCount = books.filter((book) => book.read).length;
    const visibleBooks = books.filter((book) => {
        const matchesQuery = normalize(book.title).includes(query) || normalize(book.author).includes(query);
        const matchesStatus = activeFilter === "all" || Boolean(book.read) === (activeFilter === "read");
        return matchesQuery && matchesStatus;
    });

    totalBooks.textContent = books.length;
    readBooks.textContent = completedCount;
    unreadBooks.textContent = books.length - completedCount;
    emptyLibrary.hidden = !storageLoaded || books.length > 0;
    noResults.hidden = books.length === 0 || visibleBooks.length > 0;
    libraryStatus.textContent = `${visibleBooks.length} ${visibleBooks.length === 1 ? "book" : "books"} shown.`;

    const cards = document.createDocumentFragment();
    let statusToFocus;
    for (const book of visibleBooks) {
        const card = createBookCard(book);
        cards.append(card);
        if (book === bookToFocus) {
            statusToFocus = card.querySelector(".book-status");
        }
    }
    bookList.replaceChildren(cards);

    if (bookToFocus) {
        const focusTarget = statusToFocus ?? filters.find((filter) => filter.dataset.filter === activeFilter);
        focusTarget.focus();
    }
}

function setFilter(value) {
    activeFilter = value;
    for (const filter of filters) {
        filter.setAttribute("aria-pressed", String(filter.dataset.filter === value));
    }
    renderLibrary();
}

for (const filter of filters) {
    filter.addEventListener("click", () => setFilter(filter.dataset.filter));
}

search.addEventListener("input", () => renderLibrary());

document.querySelector("#clear-filters").addEventListener("click", () => {
    search.value = "";
    setFilter("all");
    search.focus();
});

for (const button of document.querySelectorAll("[data-open-book-dialog]")) {
    button.addEventListener("click", () => {
        form.reset();
        showMessage(formError, "");
        dialog.showModal();
    });
}

for (const button of document.querySelectorAll("[data-close-book-dialog]")) {
    button.addEventListener("click", () => dialog.close());
}

form.addEventListener("input", () => showMessage(formError, ""));
form.addEventListener("submit", (event) => {
    event.preventDefault();
    const { title, author, pages, read } = form.elements;
    const newBook = {
        title: title.value.trim(),
        author: author.value.trim(),
        pages: pages.value,
        read: read.checked,
        id: Date.now(),
    };

    if (!newBook.title || !newBook.author) {
        showMessage(formError, "Enter a title and author.");
        (newBook.title ? author : title).focus();
        return;
    }

    const duplicate = books.some((book) => (
        normalize(book.title) === normalize(newBook.title)
        && normalize(book.author) === normalize(newBook.author)
    ));
    if (duplicate) {
        showMessage(formError, "This book is already on your shelf.");
        title.focus();
        return;
    }

    if (saveLibrary([...books, newBook], formError)) {
        dialog.close();
        search.value = "";
        setFilter("all");
        libraryStatus.textContent = `Added ${newBook.title} to your bookshelf.`;
        document.querySelector("#add-book").focus();
    }
});

window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && (event.key === storageKey || event.key === null)) {
        loadLibrary();
    }
});

document.querySelector("#footer-year").textContent = new Date().getFullYear();
loadLibrary();
