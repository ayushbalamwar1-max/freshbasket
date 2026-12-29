const vegetableAliases = {
    tomatoes:"tomato", tamatar:"tomato", "टमाटर":"tomato", potatoes:"potato", aloo:"potato", alu:"potato", "आलू":"potato",
    onions:"onion", pyaz:"onion", pyaaz:"onion", "प्याज":"onion", "प्याज़":"onion",
    palak:"spinach", "पालक":"spinach", carrots:"carrot", gajar:"carrot", "गाजर":"carrot",
    bhindi:"lady finger", "भिंडी":"lady finger", okra:"lady finger", "ladyfinger":"lady finger",
    "green chili":"green chilli", "हरी मिर्च":"green chilli", gobi:"cauliflower", "गोभी":"cauliflower",
    "अदरक":"ginger", adrak:"ginger", "लहसुन":"garlic", "मटर":"peas", matar:"peas",
    "धनिया":"coriander", dhaniya:"coriander", "बैंगन":"brinjal", baingan:"brinjal", "खीरा":"cucumber"
};
function vegetableQuery(value) {
    const text = value.toLowerCase().trim().replace(/[.,!?।]+$/u,"").replace(/\s+/g," ");
    return Object.hasOwn(vegetableAliases,text) ? vegetableAliases[text] : text;
}

function bindVegetableVoice(button, input, submit, notify) {
    let active;
    let timeout;
    const original = input.placeholder;
    function reset() {
        clearTimeout(timeout);
        active = null;
        input.placeholder = original;
        button.classList.remove("listening");
        button.setAttribute("aria-pressed","false");
        button.title = "Search with voice";
    }
    function fallback(message) {
        reset();
        input.focus();
        notify(message);
    }
    button.addEventListener("click", () => {
        if (active) {
            try { active.stop(); } catch { reset(); }
            return;
        }
        if (!window.isSecureContext) return fallback("Open the HTTPS website to use the microphone.");
        const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Speech) return fallback("Voice input is unavailable here. Use Chrome or your keyboard mic.");
        try {
            const recognition = new Speech();
            active = recognition;
            recognition.lang = "en-IN";
            recognition.maxAlternatives = 3;
            recognition.interimResults = false;
            button.classList.add("listening");
            button.setAttribute("aria-pressed","true");
            button.title = "Tap to stop listening";
            input.placeholder = "Listening...";
            recognition.onstart = () => { if (active === recognition) notify("Listening... Say a vegetable name."); };
            recognition.onresult = event => {
                if (active !== recognition) return;
                const options = Array.from(event.results[event.resultIndex || 0] || [], item => vegetableQuery(item.transcript));
                const query = options.find(q => q && products.some(p => p.name.toLowerCase().includes(q))) || options[0];
                if (!query) return fallback("No words detected. Try again or type a name.");
                reset();
                input.value = query;
                submit();
            };
            recognition.onerror = event => {
                if (active !== recognition) return;
                const errors = {
                    "not-allowed":"Allow microphone access in site settings, then retry.",
                    "service-not-allowed":"Speech recognition is blocked. Try Chrome or your keyboard mic.",
                    "audio-capture":"Check your microphone connection and device settings.",
                    "network":"Speech service unavailable. Check your connection or use your keyboard mic.",
                    "no-speech":"No speech detected. Tap the mic and try again."
                };
                fallback(errors[event.error] || "Voice search stopped. Try again or type a name.");
            };
            recognition.onend = () => { if (active === recognition) fallback("No result. Try again or type a name."); };
            timeout = setTimeout(() => {
                if (active !== recognition) return;
                fallback("Voice search timed out. Check microphone permissions.");
                recognition.abort();
            },20000);
            recognition.start();
        } catch { fallback("Could not start voice search. Check microphone access."); }
    });
}
