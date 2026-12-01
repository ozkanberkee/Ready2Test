/* Admin paneli etkileşimleri (jQuery). */
$(function () {
  // Toplu seçim
  function refreshSelection() {
    var n = $('input[name="ids"]:checked').length;
    $('#selected-count').text(n + ' seçili');
    $('#bulk-approve').prop('disabled', n === 0);
  }
  $('#select-all').on('change', function () {
    $('input[name="ids"]').prop('checked', this.checked);
    refreshSelection();
  });
  $(document).on('change', 'input[name="ids"]', refreshSelection);

  // Reddet modalı
  $(document).on('click', '.open-reject', function () {
    var id = $(this).data('id');
    $('#reject-form').attr('action', '/admin/products/' + id + '/reject');
    $('#reject-form textarea[name="reason"]').val('');
    $('#reject-modal').prop('hidden', false);
    $('#reject-form textarea[name="reason"]').trigger('focus');
  });
  $(document).on('click', '.modal-cancel', function () {
    $('#reject-modal').prop('hidden', true);
  });

  // Ürün detayı: sunucudan HTML parçası olarak yüklenir
  $(document).on('click', '.detail-link', function (e) {
    e.preventDefault();
    var id = $(this).data('id');
    $('#detail-panel').prop('hidden', false).html('<p class="muted">Yükleniyor…</p>');
    $.get('/admin/products/' + id + '/fragment')
      .done(function (html) { $('#detail-panel').html(html); })
      .fail(function () { $('#detail-panel').html('<p class="muted">Ürün bulunamadı</p>'); });
  });
  $(document).on('click', '.detail-close', function () {
    $('#detail-panel').prop('hidden', true).empty();
  });

  // Flash mesajı 8 sn sonra soluklaşır (kaybolmaz)
  setTimeout(function () { $('#flash').addClass('faded'); }, 8000);
});
