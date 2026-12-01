function ready(fn) {
    if (document.readyState != 'loading') {
      fn();
    } else if (document.addEventListener) {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      document.attachEvent('onreadystatechange', function() {
        if (document.readyState != 'loading')
          fn();
      });
    }
}

ready(function() {
    var anchorEls = document.querySelectorAll('.article-body a[href], .about-detail .content a[href]');
    for (var i = 0; i < anchorEls.length; i++) {
        var anchorEl = anchorEls[i];
        var href = anchorEl.getAttribute('href');
        if (!href || !href.trim()) continue;

        var url;
        try {
            url = new URL(href, document.baseURI);
        } catch (_) {
            continue;
        }
        if ((url.protocol !== 'http:' && url.protocol !== 'https:')
            || url.origin === window.location.origin) continue;

        anchorEl.setAttribute('target', '_blank');
        anchorEl.relList.add('noopener', 'noreferrer');

        if (anchorEl.classList.contains('no-icon')
            || anchorEl.querySelector('.fa-external-link-alt')) continue;

        anchorEl.appendChild(document.createTextNode(' '));
        var icon = document.createElement('i');
        icon.className = 'fas fa-external-link-alt';
        icon.setAttribute('aria-hidden', 'true');
        anchorEl.appendChild(icon);
    }
});
