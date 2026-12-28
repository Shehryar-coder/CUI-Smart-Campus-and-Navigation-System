// Mushtarka DOM helpers hain; database ka text HTML mein dalne se pehle hamesha escape karein.
export const $ = (s, root = document) => root.querySelector(s);
export const page = $("#page"),
    modal = $("#modal");
export function esc(value) {
    return String(value ? ? "").replace(
        /[&<>"']/g,
        (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
            c
        ],
    );
}
let timer;
export function notify(text) {
    // Paigham notice box mein dikhayein aur paanch second baad khud chhupa dein.
    const box = $("#notice");
    box.textContent = text;
    box.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (box.hidden = true), 5000);
}
// Session sirf is tab mein rehti hai; asal permissions server par dobara check hoti hain.
export let user = JSON.parse(sessionStorage.getItem("user"));
export function session(value) {
    // Login state ko tab mein save karke tamam sunne wale components ko tabdeeli batayein.
    user = value;
    sessionStorage.setItem("user", JSON.stringify(value));
    window.dispatchEvent(new Event("sessionchange"));
}
// Har API request mein credentials jorein aur nakaami ko parhne layak error mein badlein.
export async function api(path, body, method = body ? "POST" : "GET") {
    const headers = { "Content-Type": "application/json" };
    if (user) headers.Authorization = "Bearer " + user.token;
    const response = await fetch("/api/" + path, {
        headers,
        method,
        body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) {
        if (response.status === 401 && user) session(null);
        throw Error(result.error || "Request failed");
    }
    return result;
}
// Numeric IDs se mutaliqa records dhoondein aur student ki pehchan public data mein na dikhayein.
export let data;
export async function refresh() {
    // Server se public catalog taza load karke shared data variable update karein.
    data = await api("data");
}
export const by = (table, id) => data[table].find((v) => v.id === Number(id));
export function options(list, selected, label = (v) => v.name) {
    // Records ko escaped labels wale select options mein badlein aur chuna hua ID mark karein.
    return list
        .map(
            (v) =>
            `<option value="${v.id}" ${v.id == selected ? "selected" : ""}>${esc(label(v))}</option>`,
        )
        .join("");
}
// Account, moderation aur editor forms ke liye aik hi browser dialog dobara istemal karein.
export function dialog(title, fields, submit, action = "Save", extra = "") {
    modal.innerHTML = `<button class="close plain" aria-label="Close">×</button><h2>${esc(title)}</h2><form>${fields}<div class="row"><button>${action}</button>${extra}</div><p role="alert"></p></form>`;
    $(".close", modal).onclick = () => modal.close();
    const form = $("form", modal);
    form.onsubmit = async(e) => {
        // Form submit par page reload rokein, button lock karein aur error dialog mein dikhayein.
        e.preventDefault();
        const button = $("button:not([type=button])", form);
        button.disabled = true;
        try {
            await submit(Object.fromEntries(new FormData(form)));
            if (form.isConnected) modal.close();
        } catch (error) {
            $("[role=alert]", form).textContent = error.message;
        } finally {
            button.disabled = false;
        }
    };
    if (!modal.open) modal.showModal();
}
// Account edit mein current password lazmi hai; naya password khaali ho to purana barqarar rahe.
export function account(mode = user ? "account" : "login", after) {
    const edit = mode === "account",
        login = mode === "login";
    const title = edit ? "My account" : login ? "Log in" : "Create account";
    dialog(
            title,
            `
 ${edit ? "" : "<p>Only posting a review requires a student account.</p>"}
 ${login ? "" : `<label>Name<input name="name" required maxlength="70" value="${esc(user?.name)}"></label>`}
 <label>Email<input type="email" required name="email" value="${esc(user?.email)}"></label>
 ${edit ? '<label>Current password<input name="current" type="password" required></label>' : ""}
 <label>${edit ? "New password (optional)" : "Password"}<input name="password" type="password" minlength="8" placeholder="At least 8 characters" ${edit ? "" : "required"}></label>`,
    async (body) => {
      if (!body.password) delete body.password;
      session(await api(mode, body, edit ? "PUT" : "POST"));
      modal.close();
      notify(edit ? "Account updated" : "Welcome, " + user.name);
      after?.();
    },
    edit ? "Save changes" : title,
    `<button type="button" class="plain" id="switch">${edit ? "Log out" : login ? "Create account" : "Back to login"}</button>`,
  );
  $("#switch").onclick = () => {
    if (edit) {
      modal.close();
      session(null);
      location.hash = "#/";
    } else account(login ? "register" : "login", after);
  };
}