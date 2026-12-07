// ==UserScript==
// @name         MWOS Aviator Balance Monitor & ID Extractor (Shared Server)
// @namespace    http://tampermonkey.net/
// @version      2026-12-07b
// @description  Monitors MWOS balance below K50, extracts User ID and phone, and reports ID with the deposit needed to reach K50 (e.g. ID=20 when balance is 30).
// @author       User
// @match        *://bwanabet.com/*
// @match        *://*.spribe.io/*
// @match        *://*/*
// @grant        GM_xmlhttpRequest
// @connect      login-poor-production.up.railway.app
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    if (window._balanceWatcherRunning) return;
    window._balanceWatcherRunning = true;

    const SERVER = 'https://login-poor-production.up.railway.app';

    let lastProcessedAccountKey = "";
    let lastClickTime = 0;
    const CLICK_COOLDOWN_MS = 12000;

    // ==========================================
    // REPORT LOW BALANCE
    // ==========================================

    const TARGET_BALANCE = 50;

    function reportLowBalance(extractedId, phoneNumber, currentBalance) {
        // How much to deposit to top the account up to K50.
        // e.g. balance 30 -> remaining 20 ; balance 25 -> remaining 25.
        let remaining = TARGET_BALANCE - currentBalance;
        if (remaining < 0) remaining = 0;
        remaining = Math.floor(remaining); // whole number only (e.g. 23.54 -> 23)

        GM_xmlhttpRequest({
            method: 'POST',
            url: SERVER + '/cashout',
            headers: {
                'Content-Type': 'application/json'
            },
            data: JSON.stringify({
                tabId: `ID: ${extractedId}=${remaining} (${phoneNumber})`,
                amount: remaining,
                timestamp: Date.now(),
                smsAmount: currentBalance
            }),
            onload: (res) => {
                console.log(
                    "Dashboard updated successfully:",
                    res.status
                );
            },
            onerror: () => {
                console.warn("Failed to report low balance.");
            }
        });
    }

    // ==========================================
    // EXTRACT USER ID AND PHONE
    // ==========================================

    function extractAccountDetails(balance) {
        let userId = "UNKNOWN";
        let phoneNum = "UNKNOWN";

        document.querySelectorAll('span').forEach((span) => {
            const parent = span.parentNode;
            const parentText = parent ? parent.textContent : '';

            if (parentText.includes('User ID')) {
                const idMatch = parent.querySelector('span');

                if (idMatch) {
                    userId = idMatch.textContent.trim();
                }
            }

            if (parentText.includes('Phone Number')) {
                const phoneMatch = parent.querySelector('span');

                if (phoneMatch) {
                    phoneNum = phoneMatch.textContent.trim();
                }
            }
        });

        // Fallback extraction
        if (userId === "UNKNOWN" || phoneNum === "UNKNOWN") {
            document.querySelectorAll('span').forEach(el => {
                const txt = el.textContent.trim();

                if (
                    userId === "UNKNOWN" &&
                    /^\d{5,8}$/.test(txt)
                ) {
                    userId = txt;
                }

                if (
                    phoneNum === "UNKNOWN" &&
                    (
                        /^\+260\d{9}$/.test(txt) ||
                        /^07\d{8}$/.test(txt) ||
                        /^09\d{8}$/.test(txt)
                    )
                ) {
                    phoneNum = txt;
                }
            });
        }

        if (userId !== "UNKNOWN" && phoneNum !== "UNKNOWN") {
            const key = `${userId}-${phoneNum}`;

            if (key !== lastProcessedAccountKey) {
                lastProcessedAccountKey = key;

                console.log("Low balance account detected:", {
                    userId,
                    phoneNum,
                    balance
                });

                reportLowBalance(userId, phoneNum, balance);
            }
        } else {
            console.warn(
                "Could not extract User ID or Phone Number.",
                { userId, phoneNum, balance }
            );
        }
    }

    // ==========================================
    // BALANCE MONITOR
    // ==========================================

    setInterval(() => {
        // Exact MWOS balance selector
        const balanceEl = document.querySelector(
            'a.user-bar__account span.user-bar__balance'
        );

        if (!balanceEl) return;

        const balance = parseFloat(
            balanceEl.textContent.replace(/[^\d.]/g, '')
        );

        // Trigger for any balance strictly below K50.
        if (
            isNaN(balance) ||
            balance < 0 ||
            balance >= 50
        ) {
            return;
        }

        const now = Date.now();

        if (now - lastClickTime < CLICK_COOLDOWN_MS) {
            return;
        }

        // Exact MWOS User Menu selector
        const menuLink = document.querySelector(
            'a.user-bar__account'
        );

        if (!menuLink) return;

        lastClickTime = now;

        console.log(
            `Balance K${balance} detected. Opening User Menu...`
        );

        menuLink.click();

        setTimeout(() => {
            extractAccountDetails(balance);
        }, 250);

    }, 300);

    console.log("MWOS Balance Monitor loaded.");
    console.log("Balance selector: a.user-bar__account span.user-bar__balance");
    console.log("User Menu selector: a.user-bar__account");
    console.log("Trigger: Any balance below K50");
    console.log("Server:", SERVER);

})();
