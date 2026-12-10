#
# Copyright (c) 2015-2021 Thierry Florac <tflorac AT ulthar.net>
# All Rights Reserved.
#
# This software is subject to the provisions of the Zope Public License,
# Version 2.1 (ZPL).  A copy of the ZPL should accompany this distribution.
# THIS SOFTWARE IS PROVIDED "AS IS" AND ANY AND ALL EXPRESS OR IMPLIED
# WARRANTIES ARE DISCLAIMED, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
# WARRANTIES OF TITLE, MERCHANTABILITY, AGAINST INFRINGEMENT, AND FITNESS
# FOR A PARTICULAR PURPOSE.
#

"""PyAMS_portal.zmi.widget module

This module defines a custom widget used to select portlet renderer, which
provides access to custom renderer settings, if any.
"""

from zope.interface import implementer
from zope.interface.interfaces import ComponentLookupError

from myams_js.interfaces import IUIConfiguration
from pyams_form.browser.select import SelectWidget
from pyams_form.interfaces import INPUT_MODE
from pyams_form.template import widget_template_config
from pyams_form.widget import FieldWidget
from pyams_portal.utils import get_portal_page
from pyams_portal.zmi.interfaces import IPortalTemplatePortletEditForm, IRendererSelectWidget
from pyams_utils.adapter import adapter_config
from pyams_utils.dict import merge_dict
from pyams_utils.fanstatic import get_resource_path
from pyams_utils.interfaces.data import IObjectData
from pyams_utils.url import absolute_url
from pyams_zmi.interfaces import IAdminLayer
from pyams_zmi.ui.widget import SelectWidgetUIConfiguration

__docformat__ = 'restructuredtext'

from pyams_portal import _


@widget_template_config(mode=INPUT_MODE,
                        template='templates/renderer-input.pt',
                        layer=IAdminLayer)
@implementer(IRendererSelectWidget)
class RendererSelectWidget(SelectWidget):
    """Portlet renderer widget"""

    format_renderers = True
    no_value_message = _("No selected renderer (use default)")

    @property
    def show_renderer_properties(self):
        """Getter to check access to renderer properties action"""
        renderer = self.context.get_renderer(self.request)
        return (renderer is not None) and (renderer.settings_interface is not None)


def RendererSelectFieldWidget(field, request):  # pylint: disable=invalid-name
    """Portlet renderer field widget"""
    return FieldWidget(field, RendererSelectWidget(request))


@adapter_config(required=(RendererSelectWidget, IAdminLayer),
                provides=IUIConfiguration)
class RendererSelectWidgetUIConfiguration(SelectWidgetUIConfiguration):
    """Portlet renderer widget UI configuration"""

    def to_ui_config(self, **kwargs):
        widget = self.context
        request = self.request
        translate = request.localizer.translate
        page_name = request.get_param('page_name', '')
        portlet_id = request.get_param('form.widgets.portlet_id', '')
        context = request.context
        if IPortalTemplatePortletEditForm.providedBy(context):
            context = context.initial_context
        try:
            page = get_portal_page(context, page_name)
        except ComponentLookupError:
            inner_config = super().to_ui_config(**kwargs)
        else:
            inner_config = merge_dict({
                'props': {
                    'load_options_url': absolute_url(page, request, f'get-renderers.json', {
                        'page_name': page_name,
                        'portlet_id': portlet_id
                    }),
                    'image_size': 128,
                    'default_options': True
                }
            }, super().to_ui_config(**kwargs))
        result = {
            'type': 'form.input-group',
            'name': widget.name,
            'label': translate(widget.label),
            'props': {
                'inner_field': inner_config
            }
        }
        if widget.show_renderer_properties:
            result['props']['buttons'] = [{
                'icon': 'fa6/FaPenToSquare',
                'title': translate(_("Set renderer settings")),
                'variant': 'primary',
                'action': {
                    'type': 'modal',
                    'target': absolute_url(widget.context, widget.request,
                                           'renderer-settings.html/ui-config.json'),
                }
            }] if request.has_permission(widget.form.edit_permission, context=widget.context) else []
        return result
