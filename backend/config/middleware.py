"""What every answer from this app carries."""


def never_stored(get_response):
    """Nothing this app answers may be kept by a browser or a cache: a page behind a link, or a household's data.

    The frontend's built files are not answered by this app; the host serves those.
    """

    def middleware(request):
        response = get_response(request)
        response.setdefault("Cache-Control", "no-store")
        # No search engine may list an answer, and no other site may show this one inside a frame.
        response.setdefault("X-Robots-Tag", "noindex, nofollow")
        response.setdefault("Content-Security-Policy", "frame-ancestors 'none'")
        response.setdefault("X-Frame-Options", "DENY")
        return response

    return middleware
