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
// ディスクレーマーの開閉・ブラウザ履歴対応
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
    // ディスクレーマーを表示する
    // ==============================

    function showDisclaimer() {

        modal.hidden = false;
        closeButton.focus();

    }

    // ==============================
    // ディスクレーマーを非表示にする
    // ==============================

    function hideDisclaimer() {

        modal.hidden = true;

        if (previousFocus?.isConnected) {
            previousFocus.focus();
        }

    }

    // ==============================
    // 通常操作で開く
    // ==============================

    function openDisclaimer() {

        if (!modal.hidden) return;

        previousFocus = document.activeElement;

        // 現在のWAC表示状態を引き継いで
        // ディスクレーマー表示状態を履歴に追加

        const state = {
            ...(history.state || {}),
            disclaimerOpen: true
        };

        history.pushState(state, "");

        showDisclaimer();

    }

    // ==============================
    // 通常操作で閉じる
    // ==============================

    function closeDisclaimer() {

        if (modal.hidden) return;

        // ディスクレーマーを開いた履歴があれば
        // ブラウザ履歴を一つ戻す

        if (history.state?.disclaimerOpen) {

            history.back();

        } else {

            hideDisclaimer();

        }

    }

    // ==============================
    // ボタン操作
    // ==============================

    button.addEventListener(
        "click",
        openDisclaimer
    );

    closeButton.addEventListener(
        "click",
        closeDisclaimer
    );

    // ==============================
    // 背景クリック
    // ==============================

    modal.addEventListener("click", event => {

        if (event.target === modal) {
            closeDisclaimer();
        }

    });

    // ==============================
    // Escapeキー
    // ==============================

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !modal.hidden
        ) {

            closeDisclaimer();

        }

    });

    // ==============================
    // ブラウザの戻る・進む
    // ==============================

    window.addEventListener("popstate", event => {

        if (event.state?.disclaimerOpen) {

            showDisclaimer();

        } else if (!modal.hidden) {

            hideDisclaimer();

        }

    });

    // ==============================
    // Tabキーの移動範囲を制限
    // ==============================

    modal.addEventListener("keydown", event => {

        if (event.key !== "Tab") return;

        const focusable = [
            ...modal.querySelectorAll(
                'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
            )
        ].filter(el => !el.disabled);

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (
            event.shiftKey &&
            document.activeElement === first
        ) {

            event.preventDefault();
            last.focus();

        } else if (
            !event.shiftKey &&
            document.activeElement === last
        ) {

            event.preventDefault();
            first.focus();

        }

    });

}


// =====================================================
// フォント読み込み後にオープニング開始
// =====================================================

document.addEventListener("DOMContentLoaded", async () => {

    // ディスクレーマーは先に初期化
    initializeDisclaimer();

    // Montserratの読み込み完了を待つ
    try {

        await document.fonts.load(
            '700 30px "Montserrat"'
        );

    } catch (error) {

        console.warn(
            "フォント読み込み確認に失敗:",
            error
        );

    }

    // フォントの準備完了

    document.documentElement.classList.add("font-ready");

    // フォントが揃ってから演出開始
    initializeIntro();

});
