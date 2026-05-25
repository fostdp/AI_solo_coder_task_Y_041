(function(global) {
    'use strict';
    
    const VocalAudio = {
        VocalFold: null,
        VocalTract: null,
        AudioPipeline: null
    };
    
    function loadScript(url, callback) {
        const script = document.createElement('script');
        script.src = url;
        script.onload = callback;
        document.head.appendChild(script);
    }
    
    function loadModules(callback) {
        let loaded = 0;
        const total = 3;
        
        const checkLoaded = () => {
            loaded++;
            if (loaded >= total && callback) {
                callback(VocalAudio);
            }
        };
        
        loadScript('modules/VocalFold.js?v=2', () => {
            VocalAudio.VocalFold = window.VocalFold;
            checkLoaded();
        });
        
        loadScript('modules/VocalTract.js?v=2', () => {
            VocalAudio.VocalTract = window.VocalTract;
            checkLoaded();
        });
        
        loadScript('modules/AudioPipeline.js?v=2', () => {
            VocalAudio.AudioPipeline = window.AudioPipeline;
            checkLoaded();
        });
    }
    
    global.VocalAudioLoader = {
        load: loadModules,
        modules: VocalAudio
    };
    
})(window);
