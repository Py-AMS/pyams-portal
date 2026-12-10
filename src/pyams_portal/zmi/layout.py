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

"""PyAMS_portal.zmi.layout module

This module defines all components required to handle layout of portal templates.
"""

import json

from pyramid.decorator import reify
from pyramid.renderers import render
from pyramid.view import view_config
from zope.copy import copy
from zope.interface import Interface, implementer

from myams_js.interfaces import IContentUIConfiguration
from myams_js.ui import get_icon_name
from pyams_form.ajax import ajax_form_config
from pyams_form.button import Buttons, handler
from pyams_form.field import Fields
from pyams_form.interfaces.form import IAJAXFormRenderer
from pyams_layer.interfaces import IPyAMSLayer
from pyams_pagelet.pagelet import pagelet_config
from pyams_portal.interfaces import IPortalContext, IPortalPage, IPortalPortletsConfiguration, \
    IPortalTemplate, IPortalTemplateConfiguration, IPortalTemplateContainer, \
    IPortalTemplateContainerConfiguration, IPortlet, IPortletPreviewer, LOCAL_TEMPLATE_NAME, \
    MANAGE_TEMPLATE_PERMISSION
from pyams_portal.page import check_local_template
from pyams_portal.utils import get_portal_page
from pyams_security.interfaces import IViewContextPermissionChecker
from pyams_security.interfaces.base import FORBIDDEN_PERMISSION
from pyams_security.permission import get_edit_permission
from pyams_site.interfaces import ISiteRoot
from pyams_skin.interfaces import BOOTSTRAP_SIZES
from pyams_skin.interfaces.viewlet import IBreadcrumbItem, IHelpViewletManager
from pyams_skin.schema.button import CloseButton, SubmitButton
from pyams_skin.viewlet.help import AlertMessage
from pyams_skin.viewlet.menu import MenuItem
from pyams_template.template import template_config
from pyams_utils.adapter import ContextRequestViewAdapter, adapter_config
from pyams_utils.interfaces import MISSING_INFO
from pyams_utils.interfaces.intids import IUniqueID
from pyams_utils.registry import query_utility
from pyams_utils.traversing import get_parent
from pyams_utils.url import absolute_url
from pyams_viewlet.manager import viewletmanager_config
from pyams_viewlet.viewlet import viewlet_config
from pyams_zmi.form import AdminModalAddForm
from pyams_zmi.interfaces import IAdminLayer, IInnerAdminView, TITLE_SPAN_BREAK
from pyams_zmi.interfaces.form import IFormTitle
from pyams_zmi.interfaces.viewlet import IContentManagementMenu, IContextActionsDropdownMenu, IMenuHeader, \
    IPropertiesMenu, ISiteManagementMenu
from pyams_zmi.ui import InnerPageUIConfiguration
from pyams_zmi.ui.action import get_json_navigation_event
from pyams_zmi.utils import get_object_label
from pyams_zmi.zmi.viewlet.breadcrumb import AdminLayerBreadcrumbItem
from pyams_zmi.zmi.viewlet.menu import NavigationMenuItem

__docformat__ = 'restructuredtext'

from pyams_portal import _  # pylint: disable=ungrouped-imports


@adapter_config(required=(IPortalTemplate, IAdminLayer, Interface, ISiteManagementMenu),
                provides=IMenuHeader)
def portal_template_menu_header(context, request, view, manager):  # pylint: disable=unused-argument
    """Portal template menu header"""
    return _("Portal template")


@viewletmanager_config(name='layout.menu',
                       context=IPortalTemplate, layer=IAdminLayer,
                       manager=IContentManagementMenu, weight=10,
                       provides=IPropertiesMenu,
                       permission=MANAGE_TEMPLATE_PERMISSION)
class PortalTemplateLayoutMenu(NavigationMenuItem):
    """Portal template layout menu"""

    label = _("Page layout")
    icon_class = 'far fa-object-group'
    href = '#layout.html'


@adapter_config(required=(IPortalTemplate, IAdminLayer, Interface),
                provides=IBreadcrumbItem)
class PortalTemplateBreadcrumbItem(AdminLayerBreadcrumbItem):
    """Portal template breadcrumb item"""

    @property
    def label(self):
        """Label getter"""
        return self.context.name


@pagelet_config(name='layout.html',
                context=IPortalTemplate, layer=IPyAMSLayer,
                permission=MANAGE_TEMPLATE_PERMISSION)
@implementer(IInnerAdminView)
class PortalTemplateLayoutView:  # pylint: disable=no-member
    """Portal template layout view"""

    page_name = ''

    @property
    def title(self):
        """View title getter"""
        translate = self.request.localizer.translate
        container = get_parent(self.context, IPortalTemplateContainer)
        if container is None:
            context = get_parent(self.context, IPortalContext)
            page = self.get_portal_page(context)
            if page.use_local_template:
                return _("Local template configuration")
            if page.template.name == LOCAL_TEMPLATE_NAME:
                return _("Inherited local template configuration")
            return translate(_("« {} » shared template configuration")).format(page.template.name)
        return translate(_("« {} » template configuration")).format(self.context.name)

    def get_portal_page(self, context=None):
        """Portal page getter"""
        if context is None:
            context = self.context
        return get_portal_page(context, page_name=self.page_name)

    def get_template(self):
        """Template getter"""
        return self.context

    def get_context(self):
        """Context getter"""
        return self.context

    @property
    def can_change(self):
        """Change checker"""
        return self.request.has_permission(MANAGE_TEMPLATE_PERMISSION, context=self.get_context())

    @reify
    def template_configuration(self):
        """Template configuration getter"""
        template = self.get_template()
        return IPortalTemplateConfiguration(template)

    @reify
    def portlets_configuration(self):
        """Portlets configuration getter"""
        return IPortalPortletsConfiguration(self.get_portal_page())

    @property
    def selected_portlets(self):
        """Selected portlets getter"""
        container = query_utility(IPortalTemplateContainer)
        configuration = IPortalTemplateContainerConfiguration(container)
        utility = self.request.registry.queryUtility
        return filter(lambda x: x is not None, [
            utility(IPortlet, name=portlet_name)
            for portlet_name in (configuration.toolbar_portlets or ())
        ])

    def get_portlet(self, name):
        """Portlet utility getter"""
        return self.request.registry.queryUtility(IPortlet, name=name)

    def get_portlet_add_label(self, portlet):
        """Portlet add label getter"""
        translate = self.request.localizer.translate
        return translate(_("Add component: {0}<br />"
                           "Drag and drop button to page template to "
                           "position new row")).format(translate(portlet.label).lower())

    def get_portlet_label(self, name):
        """Portlet label getter"""
        portlet = self.get_portlet(name)
        if portlet is not None:
            return self.request.localizer.translate(portlet.label)
        return self.request.localizer.translate(_("{{ missing portlet }}"))

    def get_portlet_preview(self, portlet_id):
        """Portlet preview getter"""
        configuration = self.portlets_configuration
        portlet_config = configuration.get_portlet_configuration(portlet_id)
        settings = portlet_config.settings
        previewer = self.request.registry.queryMultiAdapter(
            (self.get_context(), self.request, self, settings),
            IPortletPreviewer)
        if previewer is not None:
            previewer.update()
            return render('templates/portlet-preview.pt', {
                'config': portlet_config,
                'can_change': self.can_change,
                'can_delete':
                    IPortalTemplate.providedBy(self.context) or
                    self.get_portal_page(self.context).use_local_template,
                'label': self.get_portlet_label(portlet_config.portlet_name),
                'portlet': previewer.render()
            }, request=self.request)
        return ''


@adapter_config(required=(PortalTemplateLayoutView, IAdminLayer),
                provides=IContentUIConfiguration)
class PortalTemplateLayoutViewUIConfiguration(InnerPageUIConfiguration):
    """Portal template layout view UI configuration"""

    def to_ui_config(self, **kwargs):
        """UI configuration getter"""
        layout = self.context
        can_edit = bool(layout.can_change)
        return {
            'component': 'pyams_portal.page',
            'props': {
                'id': 'template-layout',
                'page_name': layout.page_name,
                'location': absolute_url(layout.get_portal_page(), self.request),
                'can_change': can_edit,
                'can_delete_portlets': can_edit,
                'device': 'lg',
                'show_devices_selector': True,
                'toolbar_portlets': self.get_toolbar_configuration(),
                'rows': self.get_rows_configuration()
            }
        }

    # def get_card_config(self, result: list, view: IInnerPage, request: IRequest, **kwargs) -> dict:
    #     """Main view card getter"""
    #     result = super().get_card_config(result, view, request, **kwargs)
        

    def get_toolbar_configuration(self):
        """Toolbar configuration getter"""
        layout = self.context
        translate = self.request.localizer.translate
        return [{
            'name': portlet.name,
            'label': translate(portlet.label),
            'icon': get_icon_name(portlet.toolbar_css_class)
        } for portlet in layout.selected_portlets]

    def get_rows_configuration(self):
        """Rows configuration getter"""
        layout = self.context
        template_config = layout.template_configuration
        return [{
            'slots': self.get_slots_configuration(row)
        } for row in range(template_config.rows)]

    def get_slots_configuration(self, row: int):
        """Slots configuration getter"""
        layout = self.context
        template_config = layout.template_configuration
        slots = []
        for slot_name in template_config.get_slots(row):
            slot_config = template_config.get_slot_configuration(slot_name)
            slots.append({
                'name': slot_name,
                'visible': slot_config.visible,
                'widths': {
                    device: getattr(slot_config, f'{device}_width', 12)
                    for device in BOOTSTRAP_SIZES
                },
                'offsets': {
                    device: getattr(slot_config, f'{device}_offset', 0)
                    for device in BOOTSTRAP_SIZES
                },
                'css_class': slot_config.css_class,
                'portlets': self.get_portlets_configuration(row, slot_name)
            })
        return slots

    def get_portlets_configuration(self, row: int, slot_name: str):
        """Portlets configuration getter"""
        layout = self.context
        request = self.request
        translate = request.localizer.translate
        template_config = layout.template_configuration
        portlets_config = layout.portlets_configuration
        portlets = []
        for portlet_id in template_config.slot_config[slot_name].portlet_ids:
            portlet_config = portlets_config.get_portlet_configuration(portlet_id)
            settings = portlet_config.settings
            previewer = request.registry.queryMultiAdapter((layout.get_context(), request, layout, settings),
                                                           IPortletPreviewer)
            if previewer is not None:
                previewer.update()
            portlets.append({
                'id': portlet_id,
                'name': portlet_config.portlet_name,
                'label': layout.get_portlet_label(portlet_config.portlet_name),
                'renderer': translate(settings.get_renderer().label),
                'devices': {
                    device: settings.devices_visibility.get(device, True)
                    for device in BOOTSTRAP_SIZES
                },
                'preview': previewer.render() if previewer is not None else MISSING_INFO,
                'inherit_parent': portlet_config.inherit_parent if portlet_config.can_inherit else None
            })
        return portlets


#
# Rows views
#

@view_config(name='add-template-row.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='add-template-row.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def add_template_row(request):
    """Add template raw"""
    context = request.context
    check_local_template(context)
    config = IPortalTemplateConfiguration(context)
    return {
        'row_id': config.add_row()
    }


@view_config(name='set-template-row-order.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='set-template-row-order.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def set_template_row_order(request):
    """Set template rows order"""
    context = request.context
    check_local_template(context)
    config = IPortalTemplateConfiguration(context)
    row_ids = map(int, json.loads(request.get_param('rows')))
    config.set_row_order(row_ids)
    return {
        'status': 'success'
    }


@view_config(name='delete-template-row.json',
             context=IPortalTemplate,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
@view_config(name='delete-template-row.json',
             context=IPortalPage,
             request_type=IPyAMSLayer, request_method='POST',
             permission=MANAGE_TEMPLATE_PERMISSION, renderer='json')
def delete_template_row(request):
    """Delete template row"""
    context = request.context
    check_local_template(context)
    config = IPortalTemplateConfiguration(context)
    config.delete_row(request.get_param('row_id', type=int))
    return {
        'status': 'success'
    }


#
# Convert local template to shared template
#

@viewlet_config(name='share-template.menu',
                context=IPortalContext, layer=IAdminLayer, view=PortalTemplateLayoutView,
                manager=IContextActionsDropdownMenu, weight=10,
                permission=MANAGE_TEMPLATE_PERMISSION)
class LocalTemplateShareMenu(MenuItem):
    """Local template share menu"""

    def __new__(cls, context, request, view, manager):  # pylint: disable=unused-argument
        page = get_portal_page(context, page_name=view.page_name)
        if (page is None) or not page.use_local_template:
            return None
        templates = query_utility(IPortalTemplateContainer)
        if templates is None:
            return None
        if not request.has_permission(MANAGE_TEMPLATE_PERMISSION, context=templates):
            return None
        return MenuItem.__new__(cls)

    label = _("Share template")
    icon_class = 'fas fa-share'

    modal_target = True

    @property
    def href(self):
        page_name = self.view.page_name
        return f'share-{page_name}{"-" if page_name else ""}template.html'


class ILocalTemplateShareFormButtons(Interface):
    """Local template share form buttons"""

    share = SubmitButton(name='share',
                         title=_("Share template"))

    close = CloseButton(name='close',
                        title=_("Close"))


@ajax_form_config(name='share-template.html',
                  context=IPortalContext, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
class PortalContextTemplateShareForm(AdminModalAddForm):
    """Local template share form"""

    subtitle = _("Local template")
    legend = _("Share local template")

    page_name = ''
    fields = Fields(IPortalTemplate).select('name')
    buttons = Buttons(ILocalTemplateShareFormButtons)

    @property
    def edit_permission(self):
        return get_edit_permission(self.request, self.context, self, 'share')

    @handler(ILocalTemplateShareFormButtons['share'])
    def handle_share(self, action):
        """Share form button handler"""
        super().handle_add(self, action)

    def create(self, data):
        page = get_portal_page(self.context, page_name=self.page_name)
        return copy(page.local_template)

    def add(self, obj):
        templates = query_utility(IPortalTemplateContainer)
        oid = IUniqueID(obj).oid
        templates[oid] = obj
        page = get_portal_page(self.context, page_name=self.page_name)
        page.use_local_template = False
        page.shared_template = oid


@adapter_config(required=(IPortalContext, IAdminLayer, PortalContextTemplateShareForm),
                provides=IFormTitle)
def portal_template_share_form_title(context, request, form):
    """Portal template share form title"""
    if ISiteRoot.providedBy(context):
        return get_object_label(context, request, form)
    parent = get_parent(context, Interface, allow_context=False)
    return TITLE_SPAN_BREAK.format(
        get_object_label(parent, request, form),
        get_object_label(context, request, form))


@ajax_form_config(name='share-header-template.html',
                  context=IPortalContext, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
class PortalContextHeaderTemplateShareForm(PortalContextTemplateShareForm):
    """Portal context header template share form"""

    legend = _("Share local header template")

    page_name = 'header'


@ajax_form_config(name='share-footer-template.html',
                  context=IPortalContext, layer=IPyAMSLayer,
                  permission=MANAGE_TEMPLATE_PERMISSION)
class PortalContextFooterTemplateShareForm(PortalContextTemplateShareForm):
    """Portal context footer template share form"""

    legend = _("Share local footer template")

    page_name = 'footer'


@adapter_config(name='share',
                required=(IPortalContext, IAdminLayer, PortalContextTemplateShareForm),
                provides=IViewContextPermissionChecker)
class PortalContextTemplateSharePermissionChecker(ContextRequestViewAdapter):
    """Portal context share permission checker"""

    @property
    def edit_permission(self):
        """Edit permission getter"""
        page = get_portal_page(self.context, page_name=self.view.page_name)
        if (page is None) or not page.use_local_template:
            return FORBIDDEN_PERMISSION
        templates = query_utility(IPortalTemplateContainer)
        if templates is None:
            return FORBIDDEN_PERMISSION
        if not self.request.has_permission(MANAGE_TEMPLATE_PERMISSION, context=templates):
            return FORBIDDEN_PERMISSION
        return MANAGE_TEMPLATE_PERMISSION


@viewlet_config(name='share-template.help',
                context=IPortalContext, layer=IAdminLayer, view=PortalContextTemplateShareForm,
                manager=IHelpViewletManager, weight=100)
class PortalContextTemplateShareFormHelp(AlertMessage):
    """Portal context local template share form help"""

    status = 'info'
    _message = _("Sharing a local template will make a copy of it in shared templates utility.\n"
                 "Your page will then be configured to use this template, but your previous "
                 "local template will not be lost...")


@adapter_config(required=(IPortalContext, IAdminLayer, PortalContextTemplateShareForm),
                provides=IAJAXFormRenderer)
class PortalContextTemplateShareFormRenderer(ContextRequestViewAdapter):
    """Portal context template share form renderer"""

    @staticmethod
    def render(changes):
        """AJAX form renderer"""
        if changes is None:
            return None
        return {
            'status': 'success',
            '@myams.events': [
                get_json_navigation_event('content')
            ]
        }
