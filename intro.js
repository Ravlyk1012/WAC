// =====================================================
// WAC Prototype 2.0
// オープニング・ディスクレーマー制御
// =====================================================


// =====================================================
// 1. 初回訪問の判定
// =====================================================

const INTRO_STORAGE_KEY = "wac_intro_seen_v1";

function hasSeenIntro() {

    try {
        return localStorage.getItem(INTRO_STORAGE_KEY) === "true";
    } catch {
        return false;
    }

}

function markIntroSeen() {

    try {
        localStorage.setItem(INTRO_STORAGE_KEY, "true");
    } catch {
        // 保存できない環境でも表示は継続する
    }

}


// =====================================================
// 初回オープニング制御
// =====================================================

function initializeIntro() {

    const html = document.documentElement;

    const finish = () => {
        html.classList.remove("intro-pending");
        document.body.classList.remove("wac-intro");
        markIntroSeen();
    };

    if (hasSeenIntro()) {
        finish();
        return;
    }

    if (window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches) {
        finish();
        return;
    }

    // まず中央に表示
    document.body.classList.add("wac-intro");

    // ==============================
    // オープニングの時間制御
    // ==============================

    // 1秒間、中央にロゴを表示

    setTimeout(() => {

        // ロゴの移動とテキストのフェードアウト開始

        html.classList.remove("intro-pending");
        document.body.classList.remove("wac-intro");

        // 演出完了後に閲覧済みとして記録

        setTimeout(markIntroSeen, 2000);

    }, 1000);

}


// =====================================================
// 3. ディスクレーマーの開閉
// =====================================================

function initializeDisclaimer() {

    const button =
        document.getElementById("disclaimer-button");

    const modal =
        document.getElementById("disclaimer-modal");

    const closeButton =
        document.getElementById("disclaimer-close");

    let previousFocus = null;

    // ==============================
    // 開く
    // ==============================

    function openDisclaimer() {

        previousFocus = document.activeElement;

        modal.hidden = false;

        closeButton.focus();

    }

    // ==============================
    // 閉じる
    // ==============================

    function closeDisclaimer() {

        modal.hidden = true;

        if (previousFocus?.isConnected) {
            previousFocus.focus();
        }

    }

    // ボタンで開く

    button.addEventListener("click", openDisclaimer);

    // ×で閉じる

    closeButton.addEventListener("click", closeDisclaimer);

    // 背景クリックで閉じる

    modal.addEventListener("click", event => {

        if (event.target === modal) {
            closeDisclaimer();
        }

    });

    // Escapeキーで閉じる

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !modal.hidden
        ) {

            closeDisclaimer();

        }

    });

    // モーダル内でTab移動を循環させる

    modal.addEventListener("keydown", event => {

        if (event.key !== "Tab") return;

        const focusable = [...modal.querySelectorAll(
            'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )].filter(el => !el.disabled);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }

    });

}


// =====================================================
// 4. 初期化
// =====================================================

document.addEventListener("DOMContentLoaded", () => {

    initializeIntro();

    initializeDisclaimer();

});
