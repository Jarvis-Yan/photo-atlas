from app.media.processing import run_once
from test_workflows import stack, uploaded


def test_public_lists_match_photo_detail_with_private_album_memberships(stack):
    app, client, config = stack
    photo, _ = uploaded(client)
    run_once(app.state.db, config)
    app.state.db.execute('UPDATE photos SET published=1,caption=? WHERE id=?', ('Caption. ' * 100, photo))
    for name, published, archived in [('Listed', True, False), ('Draft', False, False), ('Archived', True, True)]:
        album = client.post('/api/admin/albums', json={'title': name, 'published': published}).json()['id']
        app.state.db.execute('INSERT INTO album_photos VALUES(?,?,0)', (album, photo))
        if archived:
            app.state.db.execute('UPDATE albums SET archived_at=1 WHERE id=?', (album,))
        if name == 'Listed':
            public_album = album

    expected = client.get('/api/public/photos/' + photo).json()
    # The localized API annotates the root response with its language.
    language = expected.pop('language', None)
    assert expected['album_ids'] == [public_album]
    for path in ['/api/public/footprints', '/api/public/catalog', '/api/public/albums/' + public_album]:
        plain = client.get(path, headers={'Accept-Encoding': 'identity'})
        compressed = client.get(path, headers={'Accept-Encoding': 'gzip'})
        assert compressed.status_code == plain.status_code == 200
        assert compressed.headers['content-encoding'] == 'gzip'
        assert compressed.json() == plain.json()
        assert plain.json().get('language') == language
        assert plain.json()['photos'] == [expected]
