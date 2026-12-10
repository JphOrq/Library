const storageKey = "Book";
const paletteKey = "library-palette";
const paletteSelect = document.querySelector("#palette-select");
const themeColor = document.querySelector('meta[name="theme-color"]');
const bookList = document.querySelector("#books");
const bookTemplate = document.querySelector("#book-template");
const search = document.querySelector("#book-search");
const filters = Array.from(document.querySelectorAll("[data-filter]"));
const dialog = document.querySelector("#book-dialog");
const form = document.querySelector("#book-form");
const dialogTitle = document.querySelector("#dialog-title");
const submitButton = document.querySelector("#save-book");
const {
    title: titleInput,
    author: authorInput,
    pages: totalPagesInput,
    currentPage: currentPageInput,
    read: readInput,
} = form.elements;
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
let editingBook = null;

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

function getPageCounts(book) {
    const savedTotal = Number(book.pages);
    const totalPages = Number.isSafeInteger(savedTotal) && savedTotal > 0 ? savedTotal : 0;
    const savedPage = Number(book.currentPage ?? (book.read ? totalPages : 0));
    const currentPage = Number.isSafeInteger(savedPage)
        ? Math.min(Math.max(savedPage, 0), totalPages)
        : 0;
    return { totalPages, currentPage };
}

function createBookCard(book) {
    const card = bookTemplate.content.firstElementChild.cloneNode(true);
    const status = card.querySelector(".book-status");
    const remove = card.querySelector(".remove-book");
    const progress = card.querySelector(".reading-progress");
    const progressButton = card.querySelector(".book-progress-button");
    const { totalPages, currentPage } = getPageCounts(book);
    const pageSummary = totalPages
        ? `${pageFormatter.format(currentPage)} of ${pageFormatter.format(totalPages)} ${totalPages === 1 ? "page" : "pages"}`
        : "Set page count";

    card.querySelector(".book-title").textContent = book.title;
    card.querySelector(".book-author").textContent = book.author;
    progressButton.querySelector(".book-pages").textContent = pageSummary;
    progressButton.setAttribute("aria-label", `${pageSummary}. Update progress for ${book.title}`);
    progressButton.addEventListener("click", () => openBookDialog(book));

    progress.hidden = totalPages === 0;
    progress.max = totalPages || 1;
    progress.value = currentPage;
    progress.setAttribute("aria-label", `Reading progress for ${book.title}`);

    status.setAttribute("aria-label", `Read status for ${book.title}`);
    status.setAttribute("aria-pressed", String(Boolean(book.read)));
    status.querySelector("span").textContent = book.read ? "Read" : "To read";
    status.querySelector("i").classList.add(book.read ? "fa-check" : "fa-bookmark");
    status.title = book.read ? "Mark as to read and reset progress" : "Mark as read";
    status.addEventListener("click", () => {
        const read = !book.read;
        const updatedBook = { ...book, read, currentPage: read ? totalPages : 0 };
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

function renderLibrary(bookToFocus, focusSelector = ".book-status") {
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
    let controlToFocus;
    for (const book of visibleBooks) {
        const card = createBookCard(book);
        cards.append(card);
        if (book === bookToFocus) {
            controlToFocus = card.querySelector(focusSelector);
        }
    }
    bookList.replaceChildren(cards);

    if (bookToFocus) {
        const focusTarget = controlToFocus ?? filters.find((filter) => filter.dataset.filter === activeFilter);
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

function openBookDialog(book = null) {
    editingBook = book;
    form.reset();
    showMessage(formError, "");

    dialogTitle.textContent = book ? "Update reading progress" : "Add a book";
    submitButton.textContent = book ? "Save progress" : "Add book";
    titleInput.readOnly = Boolean(book);
    authorInput.readOnly = Boolean(book);

    if (book) {
        const { totalPages, currentPage } = getPageCounts(book);
        titleInput.value = book.title;
        authorInput.value = book.author;
        totalPagesInput.value = totalPages ? String(totalPages) : "";
        currentPageInput.value = String(currentPage);
        readInput.checked = Boolean(book.read);
    }

    dialog.showModal();
    const firstField = book ? currentPageInput : titleInput;
    firstField.focus();
}

for (const button of document.querySelectorAll("[data-open-book-dialog]")) {
    button.addEventListener("click", () => openBookDialog());
}

for (const button of document.querySelectorAll("[data-close-book-dialog]")) {
    button.addEventListener("click", () => dialog.close());
}

function updateReadCheckbox() {
    const totalPages = totalPagesInput.valueAsNumber;
    readInput.checked = totalPages > 0 && currentPageInput.valueAsNumber === totalPages;
}

currentPageInput.addEventListener("input", updateReadCheckbox);
totalPagesInput.addEventListener("input", () => {
    if (readInput.checked) {
        currentPageInput.value = totalPagesInput.value || "0";
    } else {
        updateReadCheckbox();
    }
});
readInput.addEventListener("input", () => {
    currentPageInput.value = readInput.checked ? totalPagesInput.value || "0" : "0";
});

form.addEventListener("input", () => showMessage(formError, ""));
form.addEventListener("submit", (event) => {
    event.preventDefault();

    const totalPages = totalPagesInput.valueAsNumber;
    const currentPage = currentPageInput.valueAsNumber;
    if (!Number.isSafeInteger(totalPages) || totalPages < 1) {
        showMessage(formError, "Enter a total page count of at least 1.");
        totalPagesInput.focus();
        return;
    }

    if (!Number.isSafeInteger(currentPage) || currentPage < 0 || currentPage > totalPages) {
        showMessage(formError, "Enter a current page between 0 and the total page count.");
        currentPageInput.focus();
        return;
    }

    const progress = { pages: totalPages, currentPage, read: currentPage === totalPages };
    if (editingBook) {
        if (!books.includes(editingBook)) {
            showMessage(formError, "Your library changed. Close and reopen this form to try again.");
            return;
        }

        const updatedBook = { ...editingBook, ...progress };
        const nextBooks = books.map((book) => book === editingBook ? updatedBook : book);
        if (saveLibrary(nextBooks, formError)) {
            dialog.close();
            renderLibrary(updatedBook, ".book-progress-button");
            libraryStatus.textContent = `Saved reading progress for ${updatedBook.title}.`;
        }
        return;
    }

    const title = titleInput.value.trim();
    const author = authorInput.value.trim();
    if (!title || !author) {
        showMessage(formError, "Enter a title and author.");
        (title ? authorInput : titleInput).focus();
        return;
    }

    const duplicate = books.some((book) => (
        normalize(book.title) === normalize(title) && normalize(book.author) === normalize(author)
    ));
    if (duplicate) {
        showMessage(formError, "This book is already on your shelf.");
        titleInput.focus();
        return;
    }

    const newBook = { title, author, ...progress, id: Date.now() };
    if (saveLibrary([...books, newBook], formError)) {
        dialog.close();
        search.value = "";
        setFilter("all");
        libraryStatus.textContent = `Added ${newBook.title} to your bookshelf.`;
        document.querySelector("#add-book").focus();
    }
});

function applyPalette(palette) {
    const available = Array.from(paletteSelect.options).some((option) => option.value === palette);
    const selectedPalette = available ? palette : "yellow";
    const root = document.documentElement;

    root.dataset.palette = selectedPalette;
    paletteSelect.value = selectedPalette;
    themeColor.content = getComputedStyle(root).getPropertyValue("--header-bg").trim();
}

function restorePalette() {
    let savedPalette;
    try {
        savedPalette = localStorage.getItem(paletteKey);
    } catch {
        savedPalette = null;
    }
    applyPalette(savedPalette);
}

paletteSelect.addEventListener("change", () => {
    applyPalette(paletteSelect.value);
    try {
        localStorage.setItem(paletteKey, paletteSelect.value);
    } catch {
        // The selected palette still applies for this visit.
    }
});

window.addEventListener("storage", (event) => {
    if (event.storageArea !== localStorage) {
        return;
    }

    if (event.key === paletteKey || event.key === null) {
        restorePalette();
    }

    if (event.key === storageKey || event.key === null) {
        loadLibrary();
    }
});

restorePalette();
document.querySelector("#footer-year").textContent = new Date().getFullYear();
loadLibrary();
